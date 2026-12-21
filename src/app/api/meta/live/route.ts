import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveWorkspace } from '@/lib/workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API_VERSION = process.env.META_API_VERSION || 'v26.0';

type MetaRow = Record<string, unknown>;

function decryptToken(row: MetaRow, secret: string) {
  const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32));
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(String(row.token_iv), 'base64'));
  decipher.setAuthTag(Buffer.from(String(row.token_auth_tag), 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(String(row.encrypted_access_token), 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
function encryptToken(token: string, secret: string) {
  const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32));
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return { encrypted_access_token: ciphertext.toString('base64'), token_iv: iv.toString('base64'), token_auth_tag: cipher.getAuthTag().toString('base64') };
}

async function graph(path: string, token: string) {
  const url = new URL(`https://graph.facebook.com/${API_VERSION}/${path}`);
  url.searchParams.set('access_token', token);
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok || data.error) {
    const error = data.error;
    throw new Error(error?.message || `Meta Graph API returned HTTP ${response.status}`);
  }
  return data;
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'يجب تسجيل الدخول أولاً.' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });

    const workspaceContext = await resolveWorkspace(supabase, user.id);
    const workspace = workspaceContext?.workspace;
    if (!workspace) return NextResponse.json({ error: 'لم يتم العثور على مساحة العمل أو لا تملك صلاحية الوصول.' }, { status: 404 });

    const { data: connection, error: connectionError } = await supabase
      .from('meta_connections')
      .select('id,account_name,meta_account_id,status,token_expires_at,currency')
      .eq('workspace_id', workspace.id).eq('status', 'connected')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();

    if (connectionError || !connection) return NextResponse.json({ error: 'لا يوجد حساب Meta متصل.' }, { status: 404 });
    const { data: tokenRows, error: tokenError } = await supabase.rpc('get_meta_token', { p_meta_connection_id: connection.id });
    const tokenRow = Array.isArray(tokenRows) ? tokenRows[0] : tokenRows;
    if (tokenError || !tokenRow) {
      return NextResponse.json({ error: 'لم يتم العثور على رمز Meta داخل الخزنة الآمنة. أعد ربط الحساب.' }, { status: 409 });
    }
    const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
    const legacySecret = process.env.META_APP_SECRET;
    if (!encryptionKey && !legacySecret) return NextResponse.json({ error: 'إعداد تشفير رمز Meta مفقود على الخادم.' }, { status: 503 });
    if (connection.token_expires_at && new Date(connection.token_expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: 'انتهت صلاحية ربط Meta. أعد ربط الحساب.' }, { status: 401 });
    }

    let token: string;
    if (encryptionKey) {
      try {
        token = decryptToken(tokenRow as MetaRow, encryptionKey);
      } catch {
        if (!legacySecret) throw new Error('تعذر فك تشفير رمز Meta القديم.');
        token = decryptToken(tokenRow as MetaRow, legacySecret);
        const reencrypted = encryptToken(token, encryptionKey);
        const migrated = await supabase.rpc('save_meta_token', {
          p_meta_connection_id: connection.id,
          p_encrypted_access_token: reencrypted.encrypted_access_token,
          p_token_iv: reencrypted.token_iv,
          p_token_auth_tag: reencrypted.token_auth_tag,
          p_token_expires_at: connection.token_expires_at,
        });
        if (migrated.error) throw new Error('تعذر نقل رمز Meta إلى مفتاح التشفير الجديد.');
      }
    } else {
      token = decryptToken(tokenRow as MetaRow, legacySecret as string);
    }
    const accountId = String(connection.meta_account_id || '').replace(/^act_/, '');
    if (!accountId) return NextResponse.json({ error: 'لم يتم تحديد الحساب الإعلاني.' }, { status: 409 });

    const [campaignData, insightsData] = await Promise.all([
      graph(`act_${accountId}/campaigns?fields=id,name,status,effective_status,objective,daily_budget,lifetime_budget&limit=500`, token),
      graph(`act_${accountId}/insights?level=campaign&fields=campaign_id,spend,impressions,clicks,reach,ctr,cpc,cpm&date_preset=last_30d&limit=500`, token),
    ]);

    const insights = new Map<string, MetaRow>((insightsData.data || []).map((item: MetaRow) => [String(item.campaign_id), item]));
    const campaigns: Array<{ id: string; name: string; status: string; objective: string; dailyBudget: number | null; lifetimeBudget: number | null; spend: number; impressions: number; clicks: number; reach: number; ctr: number; cpc: number; cpm: number }> = (campaignData.data || []).map((campaign: MetaRow) => {
      const insight = insights.get(String(campaign.id)) || {};
      return {
        id: String(campaign.id),
        name: String(campaign.name || 'حملة بدون اسم'),
        status: String(campaign.effective_status || campaign.status || 'UNKNOWN'),
        objective: String(campaign.objective || ''),
        dailyBudget: campaign.daily_budget ? Number(campaign.daily_budget) / 100 : null,
        lifetimeBudget: campaign.lifetime_budget ? Number(campaign.lifetime_budget) / 100 : null,
        spend: Number(insight.spend || 0),
        impressions: Number(insight.impressions || 0),
        clicks: Number(insight.clicks || 0),
        reach: Number(insight.reach || 0),
        ctr: Number(insight.ctr || 0),
        cpc: Number(insight.cpc || 0),
        cpm: Number(insight.cpm || 0),
      };
    });

    const totals = campaigns.reduce((sum, c) => ({
      spend: sum.spend + c.spend,
      impressions: sum.impressions + c.impressions,
      clicks: sum.clicks + c.clicks,
      reach: sum.reach + c.reach,
    }), { spend: 0, impressions: 0, clicks: 0, reach: 0 });

    return NextResponse.json({
      source: 'Meta Marketing API',
      accountName: connection.account_name,
      accountId,
      currency: connection.currency || 'USD',
      period: 'last_30d',
      fetchedAt: new Date().toISOString(),
      refreshAfterSeconds: 60,
      totals: { ...totals, ctr: totals.impressions ? totals.clicks / totals.impressions * 100 : 0, campaigns: campaigns.length },
      campaigns,
    }, { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate', 'Pragma': 'no-cache', 'Expires': '0' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'تعذر جلب بيانات Meta حالياً.';
    return NextResponse.json({ error: message.slice(0, 240) }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
