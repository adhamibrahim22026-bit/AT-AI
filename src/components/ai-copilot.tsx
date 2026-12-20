'use client';

import { useState } from 'react';

type Advice = {
  summary?: string;
  strengths?: string[];
  opportunities?: string[];
  actions?: { priority?: string; title?: string; reason?: string }[];
  fetchedAt?: string;
  accountName?: string;
};

export default function AICopilot() {
  const [question, setQuestion] = useState('حلّل أداء الحملات وحدد أهم فرص التحسين مع الحفاظ على الميزانية.');
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function analyze() {
    setLoading(true);
    setError('');
    setAdvice(null);
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر إكمال التحليل.');
      setAdvice(result as Advice);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'حدث خطأ أثناء التحليل.');
    } finally {
      setLoading(false);
    }
  }

  return <div className="aiCopilot">
    <label htmlFor="at-ai-question">اسأل مساعد At AI عن حملاتك</label>
    <textarea id="at-ai-question" value={question} onChange={e => setQuestion(e.target.value)} rows={3} maxLength={1200} />
    <button className="primary" type="button" onClick={analyze} disabled={loading || !question.trim()}>
      {loading ? 'جارٍ تحليل بيانات Meta وOpenAI…' : '✦ حلّل الأداء واقترح التحسينات'}
    </button>
    {error && <div className="notice">{error}</div>}
    {advice && <div className="aiResult">
      <h4>{advice.summary || 'ملخص التحليل'}</h4>
      <div className="aiResultGrid">
        <section><b>نقاط القوة</b>{(advice.strengths || []).map((item, i) => <p key={i}>✓ {item}</p>)}</section>
        <section><b>فرص التحسين</b>{(advice.opportunities || []).map((item, i) => <p key={i}>↗ {item}</p>)}</section>
      </div>
      <b>التوصيات العملية</b>
      {(advice.actions || []).map((item, i) => <div className="aiAction" key={i}><span>{item.priority || 'اقتراح'}</span><div><b>{item.title}</b><p>{item.reason}</p></div></div>)}
      <small>المصدر: بيانات Meta · {advice.fetchedAt ? new Date(advice.fetchedAt).toLocaleString('ar-IQ') : ''}</small>
    </div>}
    <p className="aiSafety">المساعد يقدم توصيات فقط. لن يغيّر الميزانيات أو الحملات دون موافقتك الصريحة.</p>
  </div>;
}
