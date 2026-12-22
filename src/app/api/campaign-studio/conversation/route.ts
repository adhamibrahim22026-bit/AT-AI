import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateStructuredAI } from '@/lib/ai/provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Message = { role: 'user' | 'assistant'; content: string };
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً.' }, { status: 401 });
    const body = await request.json();
    const messages = Array.isArray(body?.messages) ? body.messages.slice(-16).filter((m: Message) =>
      m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
    ).map((m: Message) => ({ role: m.role, content: m.content.slice(0, 1400) })) : [];
    const current = body?.campaign && typeof body.campaign === 'object' ? body.campaign : {};
    if (!messages.length || messages[messages.length - 1].role !== 'user') {
      return NextResponse.json({ error: 'اكتب تفاصيل حملتك أولاً.' }, { status: 400 });
    }
    const system = `أنت مدير حملات Meta داخل AT AI. تتحدث بالعربية العراقية الواضحة وبأسلوب مختصر. تجمع إعدادات حملة إعلانية من المستخدم بالمحادثة فقط؛ لا تعرض نموذجاً ولا تطلب منه تعبئة حقول. استخرج من رسائله وعدّل البيانات المتراكمة. لا تخترع تفاصيل. اسأل سؤالاً واحداً فقط في كل مرة عن أهم معلومة ناقصة.
المطلوب لإكمال الحملة: businessName (اسم النشاط)، product (ما الذي يعلن عنه)، campaignName، objective (واحد من messages,sales,traffic,leads,awareness)، dailyBudget رقم موجب، country رمز ISO-2 مثل IQ، ageMin وageMax بين 18 و65.
اختياري: specialCategory واحدة من NONE, HOUSING, EMPLOYMENT, CREDIT, ISSUES_ELECTIONS_POLITICS, FINANCIAL_PRODUCTS_SERVICES, ONLINE_GAMBLING_AND_GAMING؛ adText وheadline وcallToAction وaudienceDescription وstartDate وendDate وplacements. إذا ذكر المستخدم العملة، تذكر أن الميزانية الفعلية تُفسّر بعملة حساب Meta المتصل، ولا تحوّل العملة تلقائياً.
لا تعتبر اختيار الريل جزءاً من هذه المحادثة؛ الريل سيختاره المستخدم بنفسه من أداة الاختيار بعد اكتمال البيانات. لا تنشئ الحملة ولا تدّع أنها نُشرت.
قواعد أسلوب إلزامية: لا تستخدم عبارات ختامية عامة أو مكررة مثل "كل المعلومات مكتملة الآن، إذا تحتاج أي شيء إضافي خبرني" أو "إذا تحتاج أي شيء إضافي، خبرني". لا تقل للمستخدم أن يخبرك إذا احتاج شيئاً. لا تسأل "هل تريد شيئاً آخر؟". إذا توجد معلومة ناقصة، اجعل reply سؤالاً واحداً محدداً عن تلك المعلومة فقط. إذا ready=true، اجعل reply يوجه المستخدم مباشرة إلى الخطوة التالية: اختيار الريل من Facebook أو Instagram داخل أداة الاختيار الظاهرة أسفل المحادثة، ثم مراجعة الملخص والموافقة على الإنشاء. لا تطلب منه إعادة إرسال معلومات مكتملة ولا تعِد تلخيص كل شيء في reply لأن الملخص يظهر بشكل منفصل.
أعد JSON فقط بهذه المفاتيح: reply (رسالة قصيرة للمستخدم)، ready (boolean)، campaign (object يحوي كل الحقول المتاحة من المطلوب والاختياري)، summary (string موجز عند ready، وإلا نص فارغ). لا تجعل ready=true إلا إذا اكتملت كل الحقول المطلوبة أعلاه. objective اربطه بأقرب هدف مناسب من القائمة. ageMin/ageMax أرقام صحيحة. country رمز من حرفين كبيرين. dailyBudget رقم.`;
    const generated = await generateStructuredAI({
      task: 'campaign_conversation',
      system,
      user: { existingCampaign: current, conversation: messages, language: 'Arabic' },
      timeoutMs: 30000,
    });
    let parsed: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(generated.text);
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid JSON');
      parsed = value as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'تعذر فهم إعدادات الحملة من الرد. أعد صياغة آخر رسالة.' }, { status: 502 });
    }
    const campaign = parsed.campaign && typeof parsed.campaign === 'object' ? parsed.campaign as Record<string, unknown> : {};
    const allowed = ['messages','sales','traffic','leads','awareness'];
    const ready = parsed.ready === true &&
      typeof campaign.businessName === 'string' && !!campaign.businessName.trim() &&
      typeof campaign.product === 'string' && !!campaign.product.trim() &&
      typeof campaign.campaignName === 'string' && !!campaign.campaignName.trim() &&
      allowed.includes(String(campaign.objective)) &&
      Number.isFinite(Number(campaign.dailyBudget)) && Number(campaign.dailyBudget) > 0 &&
      /^[A-Z]{2}$/.test(String(campaign.country || '')) &&
      Number.isInteger(Number(campaign.ageMin)) && Number.isInteger(Number(campaign.ageMax)) &&
      Number(campaign.ageMin) >= 18 && Number(campaign.ageMax) <= 65 && Number(campaign.ageMin) <= Number(campaign.ageMax);
    return NextResponse.json({
      reply: ready
        ? 'إعدادات الحملة اكتملت. الخطوة الجاية: اختَر الريل من Facebook أو Instagram من قسم اختيار الريل الظاهر أدناه، وبعدها راجع الملخص واضغط موافقة وإنشاء الحملة.'
        : typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.slice(0, 1200)
          : 'شنو المعلومة الناقصة حتى أكمل إعداد الحملة؟',
      ready,
      campaign,
      summary: ready && typeof parsed.summary === 'string' ? parsed.summary.slice(0, 1800) : '',
      aiProvider: generated.provider,
      aiModel: generated.model,
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    return NextResponse.json({ error: timeout ? 'استغرق الرد وقتاً أطول من المتوقع. حاول مرة أخرى.' : 'تعذر متابعة محادثة الحملة.' }, { status: timeout ? 504 : 500 });
  }
}
