import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const allowedObjectives = ['sales', 'messages', 'traffic', 'leads', 'awareness'] as const;
type Objective = typeof allowedObjectives[number];

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً.' }, { status: 401 });

    const length = Number(request.headers.get('content-length') || 0);
    if (length > 12000) return NextResponse.json({ error: 'حجم الطلب أكبر من المسموح.' }, { status: 413 });

    const body = await request.json();
    const businessName = typeof body?.businessName === 'string' ? body.businessName.trim().slice(0, 100) : '';
    const product = typeof body?.product === 'string' ? body.product.trim().slice(0, 500) : '';
    const objective = body?.objective as Objective;
    const budget = Number(body?.dailyBudget);
    const currency = typeof body?.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) ? body.currency : 'USD';
    const location = typeof body?.location === 'string' ? body.location.trim().slice(0, 120) : '';
    const audience = typeof body?.audience === 'string' ? body.audience.trim().slice(0, 300) : '';
    const offer = typeof body?.offer === 'string' ? body.offer.trim().slice(0, 250) : '';
    const destination = typeof body?.destination === 'string' ? body.destination.trim().slice(0, 500) : '';

    if (!businessName || !product || !allowedObjectives.includes(objective)) {
      return NextResponse.json({ error: 'أدخل اسم النشاط ووصف المنتج واختر هدف الحملة.' }, { status: 400 });
    }
    if (!Number.isFinite(budget) || budget < 1 || budget > 10000) {
      return NextResponse.json({ error: 'الميزانية اليومية يجب أن تكون بين 1 و10,000.' }, { status: 400 });
    }
    if (destination) {
      try { const url = new URL(destination); if (!['https:', 'http:'].includes(url.protocol)) throw new Error(); }
      catch { return NextResponse.json({ error: 'رابط الوجهة غير صالح.' }, { status: 400 }); }
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'مفتاح OpenAI غير مضبوط على الخادم.' }, { status: 503 });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let response: Response;
    try {
      response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature: 0.35,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'أنت خبير استراتيجي إعلانات Meta في منصة At AI. أنشئ مسودة خطة حملة احترافية باللغة العربية اعتماداً حصراً على مدخلات المستخدم. لا تخترع حقائق عن المنتج أو ضمانات أو نتائج أو أسعار. لا تدّع أن الخطة منشورة أو أن الجمهور متاح فعلياً. الميزانية المدخلة حد يومي مقترح وليست أمراً للصرف. اجعل النصوص واضحة وغير مضللة ومتوافقة مع سياسات الإعلانات. أعد JSON فقط بالمفاتيح: campaignName (string), objectiveLabel (string), metaObjectiveSuggestion (string), strategy (string), audience (array strings), budgetPlan (string), placements (array strings), creatives (array objects: format, concept, prompt), adCopies (array objects: label, primaryText, headline, description, callToAction), tests (array strings), risks (array strings), launchChecklist (array strings). اقترح 3 نسخ إعلانية. لا تضع معلومات غير موجودة ضمن صياغة الحقائق.'
            },
            {
              role: 'user',
              content: JSON.stringify({ businessName, product, objective, dailyBudget: budget, currency, location, audience, offer, destination, platform: 'Meta Facebook and Instagram', language: 'Arabic' })
            }
          ]
        })
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) return NextResponse.json({ error: 'تعذر إنشاء الخطة عبر OpenAI. تحقق من المفتاح والرصيد واسم النموذج.' }, { status: 502 });
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') return NextResponse.json({ error: 'وصل رد غير مكتمل من OpenAI.' }, { status: 502 });
    let plan: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(content);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid JSON');
      plan = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'تعذر قراءة خطة الحملة. حاول مرة أخرى.' }, { status: 502 });
    }
    return NextResponse.json({ plan, generatedAt: new Date().toISOString(), status: 'draft_only' }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    return NextResponse.json({ error: timeout ? 'استغرق إعداد الخطة وقتاً أطول من المتوقع.' : 'تعذر إعداد خطة الحملة.' }, { status: timeout ? 504 : 500 });
  }
}
