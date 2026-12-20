import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateStructuredAI } from '@/lib/ai/provider';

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

    const liveResponse = await fetch(new URL('/api/meta/live', request.url), {
      headers: { cookie: request.headers.get('cookie') || '' },
      cache: 'no-store',
      signal: AbortSignal.timeout(22000),
    });
    const live = await liveResponse.json();
    if (!liveResponse.ok) return NextResponse.json({ error: live?.error || 'تعذر قراءة بيانات Meta.' }, { status: liveResponse.status });

    const system = 'أنت محلل أداء إعلاني خبير في At AI. حلّل بيانات Meta المرفقة فقط. لا تخترع مبيعات أو تحويلات أو ROAS غير موجودة. وضّح أن المؤشرات للفترة المحددة وقد تتأخر معالجة Meta. لا تنفذ أي تغيير أو إيقاف أو تعديل ميزانية. أجب بالعربية بصيغة JSON حصراً بالمفاتيح: summary (string), strengths (array strings), opportunities (array strings), actions (array objects with priority,title,reason). اجعل التوصيات عملية ومحافظة على الميزانية.';
    const generated = await generateStructuredAI({
      task: 'performance_analysis',
      system,
      user: {
        question,
        source: live.source,
        accountName: live.accountName,
        currency: live.currency,
        period: live.period,
        fetchedAt: live.fetchedAt,
        totals: live.totals,
        campaigns: (live.campaigns || []).slice(0, 80),
      },
      timeoutMs: 25000,
    });
    const resultText = generated.text;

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
      aiProvider: generated.provider,
      aiModel: generated.model,
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return NextResponse.json(
      { error: aborted ? 'استغرق التحليل وقتاً أطول من المتوقع. حاول مرة أخرى.' : 'تعذر معالجة طلب التحليل.' },
      { status: aborted ? 504 : 500 },
    );
  }
}
