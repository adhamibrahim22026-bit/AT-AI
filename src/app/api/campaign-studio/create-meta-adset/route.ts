import { createDecipheriv, hkdfSync } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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

const optimizationByObjective: Record<string, string> = {
  traffic: 'LINK_CLICKS',
  awareness: 'REACH',
  messages: 'CONVERSATIONS',
  leads: 'LEAD_GENERATION',
  sales: 'OFFSITE_CONVERSIONS',
};

function metaErrorDetails(error: Record<string, unknown> | undefined) {
  if (!error) return { error: 'رفض Meta إنشاء مجموعة الإعلانات.' };
  const message = typeof error.message === 'string' ? error.message : 'رفض Meta إنشاء مجموعة الإعلانات.';
  const diagnostics = [
    typeof error.code === 'number' ? `Meta code: ${error.code}` : '',
    typeof error.error_subcode === 'number' ? `subcode: ${error.error_subcode}` : '',
    typeof error.type === 'string' ? `type: ${error.type}` : '',
    typeof error.error_user_title === 'string' ? error.error_user_title : '',
    typeof error.error_user_msg === 'string' ? error.error_user_msg : '',
    typeof error.fbtrace_id === 'string' ? `trace: ${error.fbtrace_id}` : '',
  ].filter(Boolean).join(' · ');
  return { error: [message, diagnostics].filter(Boolean).join(' — ').slice(0, 700) };
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً.' }, { status: 401 });

    const body = await request.json();
    if (body?.confirmCreate !== true) return NextResponse.json({ error: 'تأكيد إنشاء مجموعة الإعلانات مطلوب.' }, { status: 400 });

    const campaignId = typeof body?.campaignId === 'string' ? body.campaignId : '';
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const country = typeof body?.country === 'string' ? body.country.toUpperCase() : '';
    const currencyAmount = Number(body?.dailyBudget);
    const objective = typeof body?.objective === 'string' ? body.objective : '';
    const ageMin = Number(body?.ageMin ?? 18);
    const ageMax = Number(body?.ageMax ?? 65);

    if (!/^\d{8,30}$/.test(campaignId) || !name || !/^[A-Z]{2}$/.test(country) ||
        !Number.isFinite(currencyAmount) || currencyAmount <= 0 || currencyAmount > 10000 ||
        !optimizationByObjective[objective] || !Number.isInteger(ageMin) || !Number.isInteger(ageMax) ||
        ageMin < 18 || ageMax > 65 || ageMin > ageMax) {
      return NextResponse.json({ error: 'تحقق من اسم المجموعة والبلد والميزانية والعمر والهدف.' }, { status: 400 });
    }

    const { data: workspace } = await supabase.from('workspaces').select('id')
      .eq('owner_id', user.id).limit(1).maybeSingle();
    if (!workspace) return NextResponse.json({ error: 'لم يتم العثور على مساحة العمل.' }, { status: 404 });

    const { data: connection } = await supabase.from('meta_connections')
      .select('id,meta_account_id,currency,token_expires_at,meta_assets')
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
    if (!/^\d+$/.test(accountId)) return NextResponse.json({ error: 'معرّف الحساب الإعلاني غير صالح.' }, { status: 409 });

    const zeroDecimal = new Set(['BIF','CLP','DJF','GNF','ISK','JPY','KMF','KRW','PYG','RWF','UGX','VND','VUV','XAF','XOF','XPF']);
    const threeDecimal = new Set(['BHD','IQD','JOD','KWD','LYD','OMR','TND']);
    const currency = String(connection.currency || 'USD').toUpperCase();
    const decimals = zeroDecimal.has(currency) ? 0 : threeDecimal.has(currency) ? 3 : 2;
    const dailyBudgetMinor = Math.round(currencyAmount * (10 ** decimals));

    const assets = (connection.meta_assets || {}) as { pages?: Array<{ id?: string; name?: string }> };
    const pages = Array.isArray(assets.pages) ? assets.pages.filter(page => /^\d+$/.test(String(page.id || ''))) : [];
    const preferredPages = pages.filter(page => String(page.name || '').includes('ثوب رفاد'));
    const page = preferredPages.length === 1 ? preferredPages[0] : pages.length === 1 ? pages[0] : null;
    if (objective === 'messages' && !page?.id) {
      return NextResponse.json({ error: pages.length === 0
        ? 'لم نعثر على صفحة Facebook مرتبطة بحساب Meta. أعد ربط Meta مع صلاحية pages_show_list.'
        : 'يوجد أكثر من صفحة Facebook ولا يمكن تحديد صفحة ثوب رفاد بشكل موثوق. حدّد الصفحة الصحيحة في إعدادات ربط Meta أولاً.' }, { status: 409 });
    }

    // This campaign flow intentionally supports Messenger and Instagram Direct only.
    // Never include WhatsApp unless the user explicitly chooses it in a future UI.
    const destinationType = objective === 'messages' ? 'MESSAGING_INSTAGRAM_DIRECT_MESSENGER' : undefined;
    const promotedObject = objective === 'messages' && page?.id ? { page_id: String(page.id) } : undefined;
    const targeting = {
      geo_locations: { countries: [country] },
      age_min: ageMin,
      age_max: ageMax,
      publisher_platforms: ['facebook', 'instagram'],
      // Explicitly disable Advantage Audience unless the user opts in.
      targeting_automation: { advantage_audience: 0 },
    };
    const params = new URLSearchParams({
      name,
      campaign_id: campaignId,
      daily_budget: String(dailyBudgetMinor),
      billing_event: 'IMPRESSIONS',
      optimization_goal: optimizationByObjective[objective],
      ...(destinationType ? { destination_type: destinationType } : {}),
      ...(promotedObject ? { promoted_object: JSON.stringify(promotedObject) } : {}),
      // Explicit automatic bidding avoids Meta defaulting to a bid-cap strategy
      // that requires bid_amount. This flow uses ad-set budgets (no campaign CBO).
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      targeting: JSON.stringify(targeting),
      status: 'PAUSED',
      access_token: token,
    });

    const version = process.env.META_API_VERSION || 'v26.0';
    const response = await fetch(`https://graph.facebook.com/${version}/act_${accountId}/adsets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
    if (!response.ok || result?.error || typeof result?.id !== 'string') {
      const details = metaErrorDetails(result?.error);
      return NextResponse.json(details, { status: response.status === 400 ? 400 : 502 });
    }

    const { error: saveError } = await supabase.from('meta_ad_sets').insert({
      workspace_id: workspace.id,
      campaign_id: campaignId,
      meta_ad_set_id: result.id,
      name,
      objective,
      country,
      age_min: ageMin,
      age_max: ageMax,
      daily_budget: currencyAmount,
      currency,
      status: 'PAUSED',
    });
    if (saveError) {
      return NextResponse.json({
        success: true,
        adSetId: result.id,
        adSetName: name,
        status: 'PAUSED',
        currency,
        dailyBudget: currencyAmount,
        optimizationGoal: optimizationByObjective[objective],
        ...(destinationType ? { destinationType, promotedObject } : {}),
        targeting,
        persistenceWarning: 'تم إنشاء المجموعة في Meta، لكن تعذر حفظ سجلها في At AI. لا تعِد الإنشاء قبل مراجعة Ads Manager.',
        message: 'تم إنشاء مجموعة الإعلانات بحالة متوقفة. لم يتم إنشاء إعلان أو بدء الإنفاق.',
      }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
    }

    return NextResponse.json({
      success: true,
      adSetId: result.id,
      adSetName: name,
      status: 'PAUSED',
      currency,
      dailyBudget: currencyAmount,
      optimizationGoal: optimizationByObjective[objective],
      ...(destinationType ? { destinationType, promotedObject } : {}),
      targeting,
      message: 'تم إنشاء مجموعة الإعلانات بحالة متوقفة. لم يتم إنشاء إعلان أو بدء الإنفاق.',
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    return NextResponse.json({
      error: timeout ? 'انتهت مهلة الاتصال بـ Meta. تحقق من Ads Manager قبل إعادة المحاولة لتجنب التكرار.' : 'تعذر إنشاء مجموعة الإعلانات.',
    }, { status: timeout ? 504 : 500 });
  }
}