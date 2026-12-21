import { createDecipheriv, hkdfSync } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveWorkspace, hasWorkspaceRole } from '@/lib/workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API_VERSION = process.env.META_API_VERSION || 'v26.0';
const objectives: Record<string, string> = {
  sales: 'OUTCOME_SALES',
  messages: 'OUTCOME_ENGAGEMENT',
  traffic: 'OUTCOME_TRAFFIC',
  leads: 'OUTCOME_LEADS',
  awareness: 'OUTCOME_AWARENESS',
};
const specialCategories = new Set([
  'NONE', 'HOUSING', 'EMPLOYMENT', 'CREDIT',
  'ISSUES_ELECTIONS_POLITICS', 'FINANCIAL_PRODUCTS_SERVICES',
  'ONLINE_GAMBLING_AND_GAMING',
]);

function decryptToken(row: Record<string, unknown>, secret: string) {
  const key = Buffer.from(hkdfSync('sha256', Buffer.from(secret), Buffer.from('at-ai-meta-token-v1'), Buffer.from('aes-256-gcm'), 32));
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(String(row.token_iv), 'base64'));
  decipher.setAuthTag(Buffer.from(String(row.token_auth_tag), 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(String(row.encrypted_access_token), 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً.' }, { status: 401 });

    const body = await request.json();
    if (body?.confirmCreate !== true) {
      return NextResponse.json({ error: 'تأكيد إنشاء الحملة مطلوب.' }, { status: 400 });
    }
    const name = typeof body?.campaignName === 'string' ? body.campaignName.trim().slice(0, 120) : '';
    const objective = typeof body?.objective === 'string' ? objectives[body.objective] : undefined;
    const specialCategory = typeof body?.specialCategory === 'string' ? body.specialCategory : '';
    const country = typeof body?.specialAdCategoryCountry === 'string' ? body.specialAdCategoryCountry.toUpperCase() : '';
    if (!name || !objective || !specialCategories.has(specialCategory)) {
      return NextResponse.json({ error: 'بيانات الحملة أو فئة الإعلان الخاص غير صحيحة.' }, { status: 400 });
    }
    if (specialCategory !== 'NONE' && !/^[A-Z]{2}$/.test(country)) {
      return NextResponse.json({ error: 'اختر دولة فئة الإعلان الخاص قبل إنشاء الحملة.' }, { status: 400 });
    }

    const workspaceContext = await resolveWorkspace(supabase, user.id);
    const workspace = workspaceContext?.workspace;
    if (!workspace) return NextResponse.json({ error: 'لم يتم العثور على مساحة العمل أو لا تملك صلاحية الوصول.' }, { status: 404 });
    if (!workspaceContext || !hasWorkspaceRole(workspaceContext.role, 'manager')) return NextResponse.json({ error: 'تحتاج صلاحية مدير أو مالك لتنفيذ هذا الإجراء.' }, { status: 403 });

    const { data: connection, error: connectionError } = await supabase
      .from('meta_connections')
      .select('id,meta_account_id,token_expires_at')
      .eq('workspace_id', workspace.id).eq('status', 'connected')
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (connectionError || !connection) return NextResponse.json({ error: 'اربط حساب Meta أولاً.' }, { status: 404 });

    if (connection.token_expires_at && new Date(connection.token_expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: 'انتهت صلاحية ربط Meta. أعد ربط الحساب.' }, { status: 401 });
    }
    const { data: tokenRows, error: tokenError } = await supabase.rpc('get_meta_token', { p_meta_connection_id: connection.id });
    const tokenRow = (Array.isArray(tokenRows) ? tokenRows[0] : tokenRows) as Record<string, unknown> | null;
    if (tokenError || !tokenRow) return NextResponse.json({ error: 'رمز Meta غير متوفر في الخزنة الآمنة. أعد ربط الحساب.' }, { status: 409 });

    const secret = process.env.META_TOKEN_ENCRYPTION_KEY || process.env.META_APP_SECRET;
    if (!secret) return NextResponse.json({ error: 'مفتاح تشفير رمز Meta غير مضبوط على الخادم.' }, { status: 503 });
    let token: string;
    try { token = decryptToken(tokenRow, secret); }
    catch { return NextResponse.json({ error: 'تعذر فك تشفير رمز Meta. أعد ربط الحساب أو تحقق من مفتاح التشفير.' }, { status: 409 }); }

    const accountId = String(connection.meta_account_id || '').replace(/^act_/, '');
    if (!/^\d+$/.test(accountId)) return NextResponse.json({ error: 'معرّف الحساب الإعلاني غير صالح.' }, { status: 409 });

    const params = new URLSearchParams({
      name,
      objective,
      status: 'PAUSED',
      // Ad set budgets are used in this flow (not campaign budget optimization).
      // Meta requires this boolean explicitly when campaign-level budget is not set.
      is_adset_budget_sharing_enabled: 'false',
      special_ad_categories: JSON.stringify(specialCategory === 'NONE' ? [] : [specialCategory]),
      access_token: token,
    });
    if (specialCategory !== 'NONE') params.set('special_ad_category_country', JSON.stringify([country]));

    const response = await fetch(`https://graph.facebook.com/${API_VERSION}/act_${accountId}/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
    if (!response.ok || result?.error || typeof result?.id !== 'string') {
      const metaError = result?.error && typeof result.error === 'object' ? result.error : {};
      const metaMessage = typeof metaError.message === 'string' ? metaError.message : 'رفض Meta إنشاء الحملة.';
      const diagnostic = [
        typeof metaError.code === 'number' ? `Meta code: ${metaError.code}` : '',
        typeof metaError.error_subcode === 'number' ? `subcode: ${metaError.error_subcode}` : '',
        typeof metaError.type === 'string' ? `type: ${metaError.type}` : '',
        typeof metaError.error_user_title === 'string' ? metaError.error_user_title : '',
        typeof metaError.error_user_msg === 'string' ? metaError.error_user_msg : '',
        typeof metaError.fbtrace_id === 'string' ? `trace: ${metaError.fbtrace_id}` : '',
      ].filter(Boolean).join(' · ');
      return NextResponse.json(
        { error: [metaMessage, diagnostic].filter(Boolean).join(' — ').slice(0, 700) },
        { status: response.status === 400 ? 400 : 502 },
      );
    }

    return NextResponse.json({
      success: true,
      campaignId: result.id,
      campaignName: name,
      objective,
      status: 'PAUSED',
      message: 'تم إنشاء هيكل الحملة في Meta بحالة متوقفة. لم يتم إنشاء مجموعة إعلانية أو إعلان، ولم يبدأ أي إنفاق.',
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    return NextResponse.json(
      { error: timeout ? 'انتهت مهلة الاتصال بـ Meta. تحقق من حالة الحساب قبل إعادة المحاولة لتجنب التكرار.' : 'تعذر إنشاء الحملة في Meta.' },
      { status: timeout ? 504 : 500 },
    );
  }
}
