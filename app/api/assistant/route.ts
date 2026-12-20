import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'سجّل الدخول أولاً لاستخدام المساعد.' }, { status: 401 });

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 8000) return NextResponse.json({ error: 'حجم الطلب أكبر من المسموح.' }, { status: 413 });

    const body = await request.json();
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 1200) : '';
    if (!question) return NextResponse.json({ error: 'اكتب سؤالك للتحليل.' }, { status: 400 });

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'مفتاح OpenAI غير مضبوط على الخادم.' }, { status: 503 });

    // Get trusted Meta metrics on the server; ignore any metrics sent by the browser.
    const liveResponse = await fetch(new URL('/api/meta/live', request.url), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
      signal: AbortSignal.timeout(22000),
    });
    const live = await liveResponse.json();
    if (!liveResponse.ok) return NextResponse.json({ error: live?.error || 'تعذر قراءة بيانات Meta.' }, { status: liveResponse.status });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    let response: Response;
    try {
      response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'أنت محلل أداء إعلاني خبير في At AI. حلّل بيانات Meta المرفقة فقط. لا تخترع مبيعات أو تحويلات أو ROAS غير موجودة. وضّح أن المؤشرات للفترة المحددة وقد تتأخر معالجة Meta. لا تنفذ أي تغيير في الحملات أو الميزانيات. أجب بالعربية بصيغة JSON حصراً بالمفاتيح: summary (string), strengths (array strings), opportunities (array strings), actions (array objects with priority,title,reason).',
            },
            {
              role: 'user',
              content: JSON.stringify({
                question,
                source: live.source,
                accountName: live.accountName,
                currency: live.currency,
                period: live.period,
                fetchedAt: live.fetchedAt,
                totals: live.totals,
                campaigns: (live.campaigns || []).slice(0, 80),
              }),
            },
          ],
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) return NextResponse.json({ error: 'تعذر إكمال التحليل عبر OpenAI. تحقق من المفتاح ورصيد API واسم النموذج.' }, { status: 502 });
    const result = await response.json();
    const resultText = result?.choices?.[0]?.message?.content;
    if (typeof resultText !== 'string') return NextResponse.json({ error: 'وصل رد غير مكتمل من OpenAI.' }, { status: 502 });

    let parsed: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(resultText);
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid response');
      parsed = value as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'تعذر قراءة نتيجة التحليل. حاول مرة أخرى.' }, { status: 502 });
    }

    return NextResponse.json({
      ...parsed,
      source: live.source,
      accountName: live.accountName,
      currency: live.currency,
      period: live.period,
      fetchedAt: live.fetchedAt,
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return NextResponse.json(
      { error: aborted ? 'استغرق التحليل وقتاً أطول من المتوقع. حاول مرة أخرى.' : 'تعذر معالجة طلب التحليل.' },
      { status: aborted ? 504 : 500 },
    );
  }
}
