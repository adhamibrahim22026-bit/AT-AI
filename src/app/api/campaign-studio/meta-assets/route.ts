import { createDecipheriv, hkdfSync } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveWorkspace } from '@/lib/workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function decryptToken(row: Record<string, unknown>, secret: string) {
  const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32));
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(String(row.token_iv), 'base64'));
  decipher.setAuthTag(Buffer.from(String(row.token_auth_tag), 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(String(row.encrypted_access_token), 'base64')),
    decipher.final(),
  ]).toString('utf8');
}


export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً.' }, { status: 401 });

    const workspaceContext = await resolveWorkspace(supabase, user.id);
    const workspace = workspaceContext?.workspace;
    if (!workspace) return NextResponse.json({ error: 'لم يتم العثور على مساحة العمل.' }, { status: 404 });

    const { data: connection, error } = await supabase.from('meta_connections')
      .select('id,meta_account_id,currency,account_name,meta_assets,token_expires_at')
      .eq('workspace_id', workspace.id).eq('status', 'connected')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (error || !connection) return NextResponse.json({ error: 'اربط حساب Meta أولاً.' }, { status: 404 });
    if (connection.token_expires_at && new Date(connection.token_expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: 'انتهت صلاحية ربط Meta. أعد ربط الحساب.' }, { status: 401 });
    }

    const { data: tokenRows, error: tokenError } = await supabase.rpc('get_meta_token', { p_meta_connection_id: connection.id });
    const tokenRow = (Array.isArray(tokenRows) ? tokenRows[0] : tokenRows) as Record<string, unknown> | null;
    if (tokenError || !tokenRow) return NextResponse.json({ error: 'رمز Meta غير متوفر. أعد ربط الحساب.' }, { status: 409 });
    const secret = process.env.META_TOKEN_ENCRYPTION_KEY || process.env.META_APP_SECRET;
    if (!secret) return NextResponse.json({ error: 'مفتاح تشفير Meta غير مضبوط.' }, { status: 503 });
    let token: string;
    try { token = decryptToken(tokenRow, secret); }
    catch { return NextResponse.json({ error: 'تعذر فك تشفير رمز Meta. تحقق من مفتاح التشفير أو أعد الربط.' }, { status: 409 }); }

    const assets = (connection.meta_assets || {}) as {
      pages?: Array<{ id?: string; name?: string; instagram?: { id?: string; username?: string } | null }>;
      ad_accounts?: Array<{ id?: string; account_id?: string | number; name?: string; currency?: string; account_status?: number }>;
    };
    const pages = Array.isArray(assets.pages) ? assets.pages
      .filter((page) => /^\d+$/.test(String(page.id || '')))
      .map((page) => ({ id: String(page.id), name: String(page.name || 'Facebook Page'), instagram: page.instagram || null })) : [];
    const accountId = String(connection.meta_account_id || '').replace(/^act_/, '');
    const account = (Array.isArray(assets.ad_accounts) ? assets.ad_accounts : []).find((item) =>
      String(item.account_id || item.id || '').replace(/^act_/, '') === accountId);
    const version = process.env.META_API_VERSION || 'v26.0';
    const pixelUrl = new URL(`https://graph.facebook.com/${version}/act_${accountId}/adspixels`);
    pixelUrl.searchParams.set('fields', 'id,name');
    pixelUrl.searchParams.set('access_token', token);
    const pixelResponse = await fetch(pixelUrl, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const pixelData = await pixelResponse.json().catch(() => ({}));
    const pixels = pixelResponse.ok && !pixelData?.error && Array.isArray(pixelData.data)
      ? pixelData.data.filter((pixel: { id?: string }) => /^\d+$/.test(String(pixel.id || '')))
          .map((pixel: { id?: string; name?: string }) => ({ id: String(pixel.id), name: String(pixel.name || 'Meta Pixel') }))
      : [];
    const graphError = pixelData?.error;
    const graphMessage = typeof graphError?.error_user_msg === 'string' ? graphError.error_user_msg
      : typeof graphError?.message === 'string' ? graphError.message : '';
    const graphCode = typeof graphError?.code === 'number' ? ` (Meta code: ${graphError.code}${typeof graphError?.error_subcode === 'number' ? `/${graphError.error_subcode}` : ''})` : '';
    const pixelWarning = pixelResponse.ok && !graphError ? [] : [
      graphMessage
        ? `تعذر تحميل Meta Pixel: ${graphMessage.slice(0, 350)}${graphCode}`
        : 'تعذر قراءة Meta Pixel. تحقق من صلاحية ads_read وإمكانية وصول الحساب الإعلاني إلى Pixel.'
    ];
    return NextResponse.json({
      account: { id: accountId, name: account?.name || connection.account_name || 'Meta Ad Account', currency: connection.currency || account?.currency || 'USD', status: account?.account_status ?? null },
      pages,
      pixels,
      warnings: [
        ...(pages.length ? [] : ['لم يتم العثور على صفحات Facebook ضمن الأصول المحفوظة. أعد ربط Meta بعد منح صلاحية pages_show_list.']),
        ...pixelWarning,
      ],
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch {
    return NextResponse.json({ error: 'تعذر تحميل أصول Meta.' }, { status: 500 });
  }
}
