import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveWorkspace, hasWorkspaceRole } from '@/lib/workspace';
const API_VERSION = process.env.META_API_VERSION || 'v26.0';
type MetaRow = Record<string, unknown>;
function decryptToken(row: MetaRow, secret: string) { const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32)); const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(String(row.token_iv), 'base64')); decipher.setAuthTag(Buffer.from(String(row.token_auth_tag), 'base64')); return Buffer.concat([decipher.update(Buffer.from(String(row.encrypted_access_token), 'base64')), decipher.final()]).toString('utf8'); }
function encryptToken(token: string, secret: string) { const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32)); const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', key, iv); const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]); return { encrypted_access_token: ciphertext.toString('base64'), token_iv: iv.toString('base64'), token_auth_tag: cipher.getAuthTag().toString('base64') }; }
async function graph(path: string, token: string) { const url = new URL(`https://graph.facebook.com/${API_VERSION}/${path}`); url.searchParams.set('access_token', token); const response = await fetch(url, { cache: 'no-store' }); const data = await response.json(); if (!response.ok || data.error) throw new Error(data.error?.message || 'Meta API request failed'); return data; }
export async function POST(request: NextRequest) {
 const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) return NextResponse.redirect(new URL('/login', request.url), 303);
 const workspaceContext = await resolveWorkspace(supabase, user.id);
    const workspace = workspaceContext?.workspace; if (!workspace) return NextResponse.redirect(new URL('/dashboard?error=no_workspace', request.url), 303); if (!hasWorkspaceRole(workspaceContext.role, 'manager')) return NextResponse.redirect(new URL('/dashboard?error=forbidden', request.url), 303);
 const { data: connection } = await supabase.from('meta_connections').select('*').eq('workspace_id', workspace.id).eq('status', 'connected').order('created_at', { ascending: false }).limit(1).maybeSingle();
 if (!connection) return NextResponse.redirect(new URL('/dashboard?error=no_meta_token', request.url), 303);
 try {
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY;
  const legacySecret = process.env.META_APP_SECRET;
  if (!encryptionKey && !legacySecret) throw new Error('إعداد تشفير رمز Meta مفقود.');
  const { data: tokenRows, error: tokenError } = await supabase.rpc('get_meta_token', { p_meta_connection_id: connection.id });
  const tokenRow = (Array.isArray(tokenRows) ? tokenRows[0] : tokenRows) as MetaRow | null;
  if (tokenError || !tokenRow) throw new Error('لم يتم العثور على رمز Meta داخل الخزنة الآمنة. أعد ربط الحساب.');
  let token: string;
  if (encryptionKey) {
    try { token = decryptToken(tokenRow, encryptionKey); }
    catch {
      if (!legacySecret) throw new Error('تعذر فك تشفير رمز Meta القديم.');
      token = decryptToken(tokenRow, legacySecret);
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
    token = decryptToken(tokenRow, legacySecret as string);
  } const accountId = String(connection.meta_account_id).replace(/^act_/, '');
  const [campaignData, insightsData] = await Promise.all([graph(`act_${accountId}/campaigns?fields=id,name,status,objective,daily_budget&limit=100`, token), graph(`act_${accountId}/insights?level=campaign&fields=campaign_id,spend,impressions,clicks,reach,ctr,cpc,cpm&date_preset=last_30d&limit=500`, token)]);
  const insightMap = new Map<string, MetaRow>(((insightsData.data || []) as MetaRow[]).map((item) => [String(item.campaign_id), item])); let synced = 0;
  for (const campaign of (campaignData.data || []) as MetaRow[]) { const insight = insightMap.get(String(campaign.id)) || {}; const status = campaign.status === 'ACTIVE' ? 'active' : campaign.status === 'PAUSED' ? 'paused' : 'archived'; const row = { workspace_id: workspace.id, created_by: user.id, meta_campaign_id: String(campaign.id), meta_account_id: accountId, name: String(campaign.name || 'حملة بدون اسم'), objective: typeof campaign.objective === 'string' ? campaign.objective : null, status, daily_budget: campaign.daily_budget ? Number(campaign.daily_budget) / 100 : null, currency: connection.currency || 'USD', spend: Number(insight.spend || 0), impressions: Number(insight.impressions || 0), clicks: Number(insight.clicks || 0), reach: Number(insight.reach || 0), ctr: Number(insight.ctr || 0), cpc: Number(insight.cpc || 0), cpm: Number(insight.cpm || 0), updated_at: new Date().toISOString() }; const result = await supabase.from('campaigns').upsert(row, { onConflict: 'workspace_id,meta_campaign_id' }); if (result.error) throw new Error('تعذر حفظ إحدى الحملات في قاعدة البيانات.'); synced++; }
  const target = new URL('/dashboard', request.url); target.searchParams.set('synced', String(synced)); return NextResponse.redirect(target, 303);
 } catch (error) { const target = new URL('/dashboard', request.url); target.searchParams.set('error', 'sync_failed'); target.searchParams.set('detail', (error instanceof Error ? error.message : 'فشل التحديث').slice(0, 140)); return NextResponse.redirect(target, 303); }
}
