import { createDecipheriv, hkdfSync } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type MetaErrorDetails = {
  message: string;
  type?: string;
  code?: number | string;
  error_subcode?: number | string;
  error_user_title?: string;
  error_user_msg?: string;
  fbtrace_id?: string;
  http_status: number;
  stage: 'creative' | 'ad';
};

class MetaApiError extends Error {
  details: MetaErrorDetails;
  constructor(details: MetaErrorDetails) {
    super(details.error_user_msg || details.message);
    this.name = 'MetaApiError';
    this.details = details;
  }
}

function decryptToken(row: Record<string, unknown>, secret: string) {
  const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32));
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(String(row.token_iv), 'base64'));
  decipher.setAuthTag(Buffer.from(String(row.token_auth_tag), 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(String(row.encrypted_access_token), 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

async function graphCreate(path: string, params: URLSearchParams, version: string, stage: 'creative' | 'ad') {
  const response = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.error || typeof data?.id !== 'string') {
    const e = data?.error || {};
    throw new MetaApiError({
      message: typeof e.message === 'string' ? e.message.slice(0, 500) : 'Meta rejected the request without a message.',
      ...(typeof e.type === 'string' ? { type: e.type } : {}),
      ...(typeof e.code === 'number' || typeof e.code === 'string' ? { code: e.code } : {}),
      ...(typeof e.error_subcode === 'number' || typeof e.error_subcode === 'string' ? { error_subcode: e.error_subcode } : {}),
      ...(typeof e.error_user_title === 'string' ? { error_user_title: e.error_user_title.slice(0, 240) } : {}),
      ...(typeof e.error_user_msg === 'string' ? { error_user_msg: e.error_user_msg.slice(0, 500) } : {}),
      ...(typeof e.fbtrace_id === 'string' ? { fbtrace_id: e.fbtrace_id } : {}),
      http_status: response.status,
      stage,
    });
  }
  return String(data.id);
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً.' }, { status: 401 });

    const body = await request.json();
    if (body?.confirmCreate !== true) return NextResponse.json({ error: 'تأكيد إنشاء الإعلان مطلوب.' }, { status: 400 });
    const adSetId = typeof body?.adSetId === 'string' ? body.adSetId : '';
    const postId = typeof body?.postId === 'string' ? body.postId.trim() : '';
    const platform = body?.platform === 'instagram' ? 'instagram' : 'facebook';
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
    if (!/^\\d{8,30}$/.test(adSetId) || !(platform === 'facebook' ? /^\\d{5,30}_\\d{5,30}$/.test(postId) : /^\\d{10,30}$/.test(postId)) || !name) {
      return NextResponse.json({ error: 'اختيار الريل أو معرّف المحتوى غير صالح.' }, { status: 400 });
    }

    const { data: workspace } = await supabase.from('workspaces').select('id')
      .eq('owner_id', user.id).limit(1).maybeSingle();
    if (!workspace) return NextResponse.json({ error: 'لم يتم العثور على مساحة العمل.' }, { status: 404 });
    const { data: storedAdSet } = await supabase.from('meta_ad_sets')
      .select('id,workspace_id,meta_ad_set_id')
      .eq('workspace_id', workspace.id).eq('meta_ad_set_id', adSetId)
      .maybeSingle();
    if (!storedAdSet) return NextResponse.json({ error: 'مجموعة الإعلانات غير مسجلة في مساحة العمل هذه. أنشئ المجموعة من At AI أولاً.' }, { status: 404 });
    const { data: connection } = await supabase.from('meta_connections')
      .select('id,meta_account_id,token_expires_at')
      .eq('workspace_id', workspace.id).eq('status', 'connected')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!connection) return NextResponse.json({ error: 'اربط حساب Meta أولاً.' }, { status: 404 });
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

    const accountId = String(connection.meta_account_id || '').replace(/^act_/, '');
    if (!/^\\d+$/.test(accountId)) return NextResponse.json({ error: 'معرّف الحساب الإعلاني غير صالح.' }, { status: 409 });
    const version = process.env.META_API_VERSION || 'v26.0';

    const creativeParams = new URLSearchParams({ name: `${name} - Creative`, access_token: token });
    if (platform === 'instagram') creativeParams.set('source_instagram_media_id', postId);
    else creativeParams.set('object_story_id', postId);
    const creativeId = await graphCreate(`act_${accountId}/adcreatives`, creativeParams, version, 'creative');

    const adParams = new URLSearchParams({
      name,
      adset_id: adSetId,
      creative: JSON.stringify({ creative_id: creativeId }),
      status: 'PAUSED',
      access_token: token,
    });
    const adId = await graphCreate(`act_${accountId}/ads`, adParams, version, 'ad');
    const { error: saveAdError } = await supabase.from('meta_ads').insert({
      workspace_id: workspace.id,
      ad_set_id: storedAdSet.id,
      meta_ad_id: adId,
      meta_creative_id: creativeId,
      post_id: postId,
      platform,
      name,
      status: 'PAUSED',
    });
    if (saveAdError) {
      return NextResponse.json({
        success: true, creativeId, adId, adSetId, postId, platform, status: 'PAUSED',
        persistenceWarning: 'تم إنشاء الإعلان في Meta، لكن تعذر حفظ سجل الإعلان في At AI. لا تعِد الإنشاء قبل مراجعة Ads Manager.',
        message: 'تم إنشاء الإعلان بحالة متوقفة ولم يبدأ الإنفاق.',
      }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    }

    return NextResponse.json({
      success: true, creativeId, adId, adSetId, postId, platform, status: 'PAUSED',
      message: 'تم إنشاء الإعلان باستخدام الريل المختار من Meta، وبحالة متوقفة. لن يبدأ الإنفاق حتى توافق على تشغيله من خلال خطوة منفصلة.',
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    if (error instanceof MetaApiError) {
      return NextResponse.json({
        error: error.message || 'رفض Meta إنشاء الإعلان.',
        metaError: error.details,
      }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({
      error: timeout ? 'انتهت مهلة الاتصال بـ Meta. افحص Ads Manager قبل إعادة المحاولة لتجنب إنشاء نسخة مكررة.' : (error instanceof Error ? error.message : 'تعذر إنشاء الإعلان.'),
    }, { status: timeout ? 504 : 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
