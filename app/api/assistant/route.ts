import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Metrics = {
  spend: number;
  reach: number;
  impressions: number;
  clicks: number;
  ctr: number;
  campaigns: number;
};

function validMetrics(value: unknown): value is Metrics {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  return ["spend", "reach", "impressions", "clicks", "ctr", "campaigns"].every(
    (key) => typeof m[key] === "number" && Number.isFinite(m[key]) && (m[key] as number) >= 0
  );
}

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 32_000) {
      return NextResponse.json({ error: "حجم الطلب أكبر من المسموح." }, { status: 413 });
    }

    const body = await request.json();
    const metrics = body?.metrics;
    const question = typeof body?.question === "string" ? body.question.trim().slice(0, 1500) : "";

    if (!validMetrics(metrics) || !question) {
      return NextResponse.json({ error: "أرسل مؤشرات أداء صحيحة وسؤالاً للتحليل." }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "مفتاح OpenAI غير مضبوط. أضف OPENAI_API_KEY في إعدادات Vercel ثم أعد النشر." },
        { status: 503 }
      );
    }

    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);

    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "أنت محلل أداء إعلاني خبير لمنصة At AI. حلّل الأرقام المقدمة فقط، ولا تستنتج مبيعات أو تحويلات غير موجودة. لا تنفذ أي تغيير في الحملات أو الميزانيات. أجب بالعربية بصيغة JSON حصراً بالمفاتيح: summary (string), strengths (array strings), opportunities (array strings), actions (array objects with priority,title,reason). وضّح حدود البيانات، ولا تدّع أن البيانات مباشرة من Meta ما لم يذكر ذلك صراحة.",
            },
            { role: "user", content: JSON.stringify({ question, metrics }) },
          ],
        }),
        signal: controller.signal,
        cache: "no-store",
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      return NextResponse.json(
        { error: `تعذر على OpenAI إكمال التحليل (HTTP ${response.status}). تحقق من صلاحية المفتاح ورصيد API واسم النموذج.` },
        { status: 502 }
      );
    }

    const result = await response.json();
    const content = result?.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      return NextResponse.json({ error: "وصل رد غير مكتمل من OpenAI." }, { status: 502 });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return NextResponse.json({ error: "تعذر قراءة نتيجة التحليل. حاول مرة أخرى." }, { status: 502 });
    }

    return NextResponse.json(parsed, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return NextResponse.json(
      { error: aborted ? "استغرق التحليل وقتاً أطول من المتوقع. حاول مرة أخرى." : "تعذر معالجة طلب التحليل." },
      { status: aborted ? 504 : 500 }
    );
  }
}
