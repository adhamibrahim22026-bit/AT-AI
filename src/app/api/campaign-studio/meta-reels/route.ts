import { createDecipheriv, hkdfSync } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = Record<string, unknown>;
function decryptToken(row: Row, secret: string) {
  const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32));
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(String(row.token_iv), 'base64'));
  decipher.setAuthTag(Buffer.from(String(row.token_auth_tag), 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(String(row.encrypted_access_token), 'base64')), decipher.final()]).toString('utf8');
}
async function graph(path: string, token: string) {
  const url = new URL(`https://graph.facebook.com/${process.env.META_API_VERSION || 'v26.0'}/${path}`);
  url.searchParams.set('access_token', token);
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok || data?.error) throw new Error(data?.error?.message || 'تعذر جلب محتوى Meta.');
  return data;
}
function previewUrl(item: Row) {
  const raw = item.thumbnail_url || item.media_url || item.picture || item.full_picture;
  if (typeof raw !== 'string') return null;
  try { const url = new URL(raw); return url.protocol === 'https:' ? url.toString() : null; } catch { return null; }
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً.' }, { status: 401 });
    const { data: workspace } = await supabase.from('workspaces').select('id').eq('owner_id', user.id).limit(1).maybeSingle();
    if (!workspace) return NextResponse.json({ error: 'لم يتم العثور على مساحة العمل.' }, { status: 404 });
    const { data: connection } = await supabase.from('meta_connections')
      .select('id,meta_assets,token_expires_at').eq('workspace_id', workspace.id).eq('status', 'connected')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!connection) return NextResponse.json({ error: 'اربط حساب Meta أولاً.' }, { status: 404 });
    if (connection.token_expires_at && new Date(connection.token_expires_at).getTime() <= Date.now())
      return NextResponse.json({ error: 'انتهت صلاحية ربط Meta. أعد ربط الحساب.' }, { status: 401 });
    const { data: tokenRows, error: tokenError } = await supabase.rpc('get_meta_token', { p_meta_connection_id: connection.id });
    const tokenRow = (Array.isArray(tokenRows) ? tokenRows[0] : tokenRows) as Row | null;
    if (tokenError || !tokenRow) return NextResponse.json({ error: 'رمز Meta غير متوفر. أعد ربط الحساب.' }, { status: 409 });
    const secret = process.env.META_TOKEN_ENCRYPTION_KEY || process.env.META_APP_SECRET;
    if (!secret) return NextResponse.json({ error: 'مفتاح تشفير Meta غير مضبوط.' }, { status: 503 });
    let token: string;
    try { token = decryptToken(tokenRow, secret); }
    catch { return NextResponse.json({ error: 'تعذر فك تشفير رمز Meta. أعد ربط الحساب.' }, { status: 409 }); }

    const assets = (connection.meta_assets || {}) as { pages?: Array<{ id?: string; name?: string; instagram?: { id?: string; username?: string } | null }>; instagram_accounts?: Array<{ id?: string; username?: string }> };
    const pages = Array.isArray(assets.pages) ? assets.pages : [];
    const instagramAccounts = Array.isArray(assets.instagram_accounts) ? assets.instagram_accounts : [];
    const results: Array<{ id: string; platform: 'facebook' | 'instagram'; accountName: string; caption: string; permalink: string | null; thumbnail: string | null; createdAt: string | null; mediaId: string }> = [];
    const warnings: string[] = [];

    await Promise.all(pages.filter(p => /^\d+$/.test(String(p.id || ''))).map(async page => {
      try {
        const data = await graph(`${page.id}/published_posts?fields=id,message,created_time,permalink_url,attachments{media_type,media,url,subattachments}&limit=100`, token);
        for (const post of (data.data || []) as Row[]) {
          const attachments = (post.attachments as Row | undefined)?.data;
          const first = Array.isArray(attachments) ? attachments[0] as Row : (post.attachments as Row | undefined);
          const type = String(first?.media_type || '').toUpperCase();
          const permalink = typeof post.permalink_url === 'string' ? post.permalink_url : null;
          if (type !== 'VIDEO' && !(permalink && /\/reel\//i.test(permalink))) continue;
          const id = String(post.id || '');
          if (!/^\d+_\d+$/.test(id)) continue;
          results.push({ id, mediaId: id, platform: 'facebook', accountName: String(page.name || 'Facebook Page'), caption: String(post.message || 'ريلز بدون وصف').slice(0, 240), permalink, thumbnail: previewUrl((first?.media as Row | undefined) || {}), createdAt: typeof post.created_time === 'string' ? post.created_time : null });
        }
      } catch { warnings.push(`تعذر قراءة ريلز صفحة ${page.name || page.id}؛ تحقق من صلاحيات الصفحات.`); }
    }));

    const igAccounts = [...instagramAccounts];
    for (const page of pages) if (page.instagram?.id && !igAccounts.some(a => a.id === page.instagram?.id)) igAccounts.push(page.instagram);
    await Promise.all(igAccounts.filter(a => /^\d+$/.test(String(a.id || ''))).map(async account => {
      try {
        const data = await graph(`${account.id}/media?fields=id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp&limit=100`, token);
        for (const media of (data.data || []) as Row[]) {
          if (String(media.media_type).toUpperCase() !== 'VIDEO' || (media.media_product_type && String(media.media_product_type).toUpperCase() !== 'REELS')) continue;
          const id = String(media.id || '');
          if (!/^\d+$/.test(id)) continue;
          results.push({ id, mediaId: id, platform: 'instagram', accountName: String(account.username ? '@' + account.username : 'Instagram'), caption: String(media.caption || 'ريلز بدون وصف').slice(0, 240), permalink: typeof media.permalink === 'string' ? media.permalink : null, thumbnail: previewUrl(media), createdAt: typeof media.timestamp === 'string' ? media.timestamp : null });
        }
      } catch { warnings.push(`تعذر قراءة ريلز Instagram ${account.username ? '@' + account.username : account.id}؛ تحقق من صلاحية instagram_basic وربط الحساب الاحترافي بصفحة.`); }
    }));

    results.sort((a,b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    return NextResponse.json({ reels: results, warnings, fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message.slice(0, 220) : 'تعذر جلب ريلز Meta.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
