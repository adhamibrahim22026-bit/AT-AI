import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const metrics = body?.metrics;
    const question = typeof body?.question === "string" ? body.question.slice(0, 1500) : "";
    if (!metrics || !question.trim()) return NextResponse.json({ error: "أرسل مؤشرات الأداء وسؤالاً للتحليل." }, { status: 400 });

    const apiKey = process.env.AI_GATEWAY_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "مساعد At AI جاهز من ناحية الواجهة، لكن لم يتم إعداد AI_GATEWAY_API_KEY في Vercel بعد. أضف مفتاح مزود الذكاء الاصطناعي من إعدادات Environment Variables ثم أعد النشر." }, { status: 503 });

    const model = process.env.AT_AI_MODEL || "openai/gpt-4o-mini";
    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "أنت محلل أداء إعلاني خبير يعمل لمنصة At AI. حلّل الأرقام المقدمة فقط، ولا تستنتج مبيعات أو تحويلات غير موجودة. لا تقترح تغيير ميزانية أو إيقاف حملة كقرار تلقائي. أجب بالعربية بصيغة JSON حصراً بالمفاتيح: summary (string), strengths (array strings), opportunities (array strings), actions (array of objects with priority,title,reason). اذكر حدود البيانات بوضوح." },
          { role: "user", content: JSON.stringify({ question, metrics }) }
        ]
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      return NextResponse.json({ error: `تعذر على مزود الذكاء الاصطناعي إكمال التحليل (HTTP ${response.status}). تحقق من المفتاح والنموذج في إعدادات Vercel.` }, { status: 502 });
    }
    const result = await response.json();
    const content = result?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return NextResponse.json({ error: "وصل رد غير مكتمل من مزود الذكاء الاصطناعي." }, { status: 502 });
    let parsed: unknown;
    try { parsed = JSON.parse(content); } catch { return NextResponse.json({ error: "تعذر قراءة صيغة التحليل. حاول مرة أخرى." }, { status: 502 }); }
    return NextResponse.json(parsed, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر معالجة طلب التحليل." }, { status: 500 });
  }
}
