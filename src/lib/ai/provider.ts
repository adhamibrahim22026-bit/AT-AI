export type AITask = 'campaign_draft' | 'campaign_conversation' | 'performance_analysis';

type GenerateInput = {
  task: AITask;
  system: string;
  user: unknown;
  timeoutMs?: number;
};

type GenerateResult = {
  text: string;
  provider: 'gemini' | 'openai';
  model: string;
};

function preferredProvider(task: AITask): 'gemini' | 'openai' {
  // Gemini handles campaign ideation and conversational campaign setup; OpenAI
  // is preferred for evidence-grounded performance analysis. Both can fall back.
  return task === 'performance_analysis' ? 'openai' : 'gemini';
}

async function callGemini(system: string, user: unknown, timeoutMs: number): Promise<GenerateResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Gemini API key is not configured');
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: typeof user === 'string' ? user : JSON.stringify(user) }] }],
          generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
        }),
      },
    );
    if (!response.ok) throw new Error(`Gemini request failed (${response.status})`);
    const payload = await response.json();
    const text = payload?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part.text || '').join('');
    if (typeof text !== 'string' || !text.trim()) throw new Error('Gemini returned an empty response');
    return { text, provider: 'gemini', model };
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenAI(system: string, user: unknown, timeoutMs: number): Promise<GenerateResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OpenAI API key is not configured');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.25,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`OpenAI request failed (${response.status})`);
    const payload = await response.json();
    const text = payload?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new Error('OpenAI returned an empty response');
    return { text, provider: 'openai', model };
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateStructuredAI(input: GenerateInput): Promise<GenerateResult> {
  const timeoutMs = input.timeoutMs ?? 30000;
  const primary = preferredProvider(input.task);
  const available = {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
  };
  const order: Array<'gemini' | 'openai'> = primary === 'gemini'
    ? ['gemini', 'openai']
    : ['openai', 'gemini'];
  const candidates = order.filter(provider => available[provider]);
  if (!candidates.length) {
    throw new Error('لم يتم ضبط أي مفتاح ذكاء اصطناعي على الخادم. أضف GEMINI_API_KEY أو OPENAI_API_KEY في Vercel.');
  }

  let lastError: unknown;
  for (const provider of candidates) {
    try {
      return provider === 'gemini'
        ? await callGemini(input.system, input.user, timeoutMs)
        : await callOpenAI(input.system, input.user, timeoutMs);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    lastError instanceof Error
      ? `تعذر إكمال الطلب عبر مزوّدي الذكاء الاصطناعي. ${lastError.message}`
      : 'تعذر إكمال الطلب عبر مزوّدي الذكاء الاصطناعي.',
  );
}
