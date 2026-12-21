import { createCipheriv, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
const REDIRECT_URI = process.env.META_REDIRECT_URI || 'https://at-ai-abrahemjasim2004-2855.vercel.app/api/meta/callback';
const API_VERSION = process.env.META_API_VERSION || 'v26.0';
type MetaAdAccount = { id: string; account_id?: string | number; name?: string; currency?: string; account_status?: number };
type MetaPage = { id: string; name?: string; instagram_business_account?: { id: string; username?: string } | null };
async function graph(path: string, token: string) { const url = new URL(`https://graph.facebook.com/${API_VERSION}/${path}`); url.searchParams.set('access_token', token); const response = await fetch(url, { cache: 'no-store' }); const data = await response.json(); if (!response.ok || data.error) throw new Error(data.error?.message || 'Meta API request failed'); return data; }
function encryptToken(token: string, appSecret: string) { const key = Buffer.from(hkdfSync('sha256', Buffer.from(appSecret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32)); const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', key, iv); const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]); return { encrypted_access_token: ciphertext.toString('base64'), token_iv: iv.toString('base64'), token_auth_tag: cipher.getAuthTag().toString('base64') }; }
export async function GET(request: NextRequest) {
 const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser();
 const state = request.nextUrl.searchParams.get('state') || ''; const cookieState = request.cookies.get('at_meta_oauth_state')?.value || '';
 const clean = (url: URL) => { const response = NextResponse.redirect(url); response.cookies.set('at_meta_oauth_state', '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/meta', maxAge: 0 }); return response; };
 if (!user) return clean(new URL('/login?error=meta_session', request.url));
 if (!state || !cookieState || state.length !== cookieState.length || !timingSafeEqual(Buffer.from(state), Buffer.from(cookieState))) return clean(new URL('/dashboard?error=meta_state', request.url));
 const providerError = request.nextUrl.searchParams.get('error'); if (providerError) return clean(new URL('/dashboard?error=meta_denied', request.url));
 const code = request.nextUrl.searchParams.get('code'); const appId = process.env.META_APP_ID; const appSecret = process.env.META_APP_SECRET;
 if (!code || !appId || !appSecret) return clean(new URL('/dashboard?error=meta_config', request.url));
 try {
  const exchange = new URL(`https://graph.facebook.com/${API_VERSION}/oauth/access_token`); exchange.searchParams.set('client_id', appId); exchange.searchParams.set('client_secret', appSecret); exchange.searchParams.set('redirect_uri', REDIRECT_URI); exchange.searchParams.set('code', code);
  const shortResponse = await fetch(exchange, { cache: 'no-store' }); const shortData = await shortResponse.json(); if (!shortResponse.ok || !shortData.access_token) throw new Error('تعذر استبدال رمز Meta.');
  const longUrl = new URL(`https://graph.facebook.com/${API_VERSION}/oauth/access_token`); longUrl.searchParams.set('grant_type', 'fb_exchange_token'); longUrl.searchParams.set('client_id', appId); longUrl.searchParams.set('client_secret', appSecret); longUrl.searchParams.set('fb_exchange_token', shortData.access_token);
  const longResponse = await fetch(longUrl, { cache: 'no-store' }); const longData = await longResponse.json(); const token = longData.access_token || shortData.access_token; if (!longResponse.ok || !token) throw new Error('تعذر الحصول على رمز وصول طويل الأجل.');
  const [me, accounts, pages] = await Promise.all([graph('me?fields=id,name', token), graph('me/adaccounts?fields=id,name,account_id,account_status,currency&limit=100', token), graph('me/accounts?fields=id,name,instagram_business_account{id,username}&limit=100', token)]);
  const adAccounts = (accounts.data || []) as MetaAdAccount[]; const pageAssets = ((pages.data || []) as MetaPage[]).map((page) => ({ id: page.id, name: page.name, instagram: page.instagram_business_account ? { id: page.instagram_business_account.id, username: page.instagram_business_account.username } : null })); if (!adAccounts.length) throw new Error('لم نعثر على حساب إعلاني متاح لهذا المستخدم.');
  const selected = adAccounts.find((a) => String(a.account_id) === '957639872641956' || String(a.id) === 'act_957639872641956') || adAccounts[0];
  const { data: workspace } = await supabase.from('workspaces').select('id,name').eq('owner_id', user.id).limit(1).maybeSingle();
  if (!workspace) throw new Error('يجب أن يربط مالك مساحة العمل حساب Meta أولاً.');
  const tokenEncryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY || appSecret;
  const tokenFields = encryptToken(token, tokenEncryptionKey);
  const expiresAt = new Date(Date.now() + Number(longData.expires_in || shortData.expires_in || 3600) * 1000).toISOString();
  const saved = await supabase.from('meta_connections').upsert({ workspace_id: workspace.id, connected_by: user.id, meta_user_id: me.id, account_name: `${me.name || 'Meta'} · ${selected.name}`, currency: String(selected.currency || 'USD'), meta_account_id: String(selected.account_id || String(selected.id).replace(/^act_/, '')), status: 'connected', token_expires_at: expiresAt, granted_scopes: ['ads_management','ads_read','business_management','pages_show_list','pages_read_engagement','instagram_basic'], meta_assets: { ad_accounts: adAccounts.map((a) => ({ id: a.id, account_id: a.account_id, name: a.name, currency: a.currency, account_status: a.account_status })), pages: pageAssets, instagram_accounts: pageAssets.filter((p) => p.instagram).map((p) => p.instagram) } }, { onConflict: 'workspace_id,meta_user_id' }).select('id').single();
  if (saved.error || !saved.data) throw new Error('تمت مصادقة Meta لكن تعذر حفظ الاتصال في مساحة العمل.');
  const tokenSaved = await supabase.rpc('save_meta_token', {
    p_meta_connection_id: saved.data.id,
    p_encrypted_access_token: tokenFields.encrypted_access_token,
    p_token_iv: tokenFields.token_iv,
    p_token_auth_tag: tokenFields.token_auth_tag,
    p_token_expires_at: expiresAt,
  });
  if (tokenSaved.error) throw new Error('تم ربط Meta لكن تعذر حفظ الرمز داخل الخزنة الآمنة.');
  return clean(new URL('/dashboard?connected=meta', request.url));
 } catch (error) { const message = error instanceof Error ? error.message : 'حدث خطأ أثناء ربط Meta.'; const target = new URL('/dashboard', request.url); target.searchParams.set('error', 'meta_callback'); target.searchParams.set('detail', message.slice(0, 140)); return clean(target); }
}
