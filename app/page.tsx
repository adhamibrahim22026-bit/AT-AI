"use client";

import { useState } from "react";

type Metrics = { spend: number; reach: number; impressions: number; clicks: number; ctr: number; campaigns: number };
type Advice = { summary: string; strengths: string[]; opportunities: string[]; actions: { priority: string; title: string; reason: string }[] };

const initial: Metrics = { spend: 174.76, reach: 118950, impressions: 198246, clicks: 8988, ctr: 0.75, campaigns: 80 };

export default function Home() {
  const [metrics, setMetrics] = useState<Metrics>(initial);
  const [question, setQuestion] = useState("حلّل أداء الحملات وحدد أفضل فرص زيادة المبيعات مع الحفاظ على الميزانية.");
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    setLoading(true); setError(""); setAdvice(null);
    try {
      const response = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ metrics, question }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر إكمال التحليل.");
      setAdvice(data);
    } catch (e) { setError(e instanceof Error ? e.message : "حدث خطأ غير متوقع."); }
    finally { setLoading(false); }
  }

  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  return <main className="shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">✦</span><div><b>At AI</b><small>ذكاء إعلاني ينمّي أعمالك</small></div></div><span className="connected"><i/> بيانات الأداء المدخلة · آخر 30 يوماً</span></header>
    <section className="hero"><div><span className="eyebrow">منصة إدارة الإعلانات بالذكاء الاصطناعي</span><h1>قرارات إعلانية أذكى.<br/><em>نتائج أعمال أفضل.</em></h1><p>حلّل أداء حملات Meta، افهم ما يحدث، واكتشف فرص التحسين قبل اتخاذ أي قرار.</p></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="spark">✦</div><span>AT<br/>AI</span></div></section>
    <section className="section-head"><div><span className="eyebrow">نظرة عامة</span><h2>أداء حساب الثوب الراقي</h2></div><span className="period">آخر 30 يوماً</span></section>
    <section className="metrics">
      <Metric title="الإنفاق الإعلاني" value={money.format(metrics.spend)} hint="إجمالي الإنفاق المسجل" icon="↗"/>
      <Metric title="الوصول" value={metrics.reach.toLocaleString("en-US")} hint="أشخاص تم الوصول إليهم" icon="◎"/>
      <Metric title="مرات الظهور" value={metrics.impressions.toLocaleString("en-US")} hint="إجمالي مرات الظهور" icon="◫"/>
      <Metric title="النقرات" value={metrics.clicks.toLocaleString("en-US")} hint="إجمالي النقرات" icon="⌁"/>
    </section>
    <section className="workspace">
      <div className="assistant-card"><div className="assistant-title"><div className="ai-icon">✦</div><div><span className="eyebrow">AT AI COPILOT</span><h2>مساعدك التسويقي الذكي</h2></div><span className="beta">تجريبي</span></div>
        <p className="muted">اطلب تحليلاً للأداء أو توصيات لتحسين حملاتك. المساعد يقدم اقتراحات فقط ولا يغيّر الحملات أو الميزانيات تلقائياً.</p>
        <label htmlFor="question">ما الذي تريد تحليله؟</label><textarea id="question" value={question} onChange={e=>setQuestion(e.target.value)} rows={3}/>
        <button className="primary" onClick={analyze} disabled={loading || !question.trim()}>{loading ? "جارٍ تحليل البيانات…" : "✦  حلّل الأداء واقترح التحسينات"}</button>
        {error && <div className="notice error">{error}</div>}
        {advice && <div className="advice"><h3>{advice.summary}</h3><div className="advice-grid"><div><b>نقاط القوة</b>{advice.strengths?.map((x,i)=><p key={i}>✓ {x}</p>)}</div><div><b>فرص التحسين</b>{advice.opportunities?.map((x,i)=><p key={i}>↗ {x}</p>)}</div></div><h4>خطوات مقترحة</h4>{advice.actions?.map((x,i)=><div className="action" key={i}><span>{x.priority}</span><div><b>{x.title}</b><p>{x.reason}</p></div></div>)}</div>}
      </div>
      <aside className="side-card"><span className="eyebrow">مؤشرات الحساب</span><h3>ملخص الحملات</h3><div className="big-number">{metrics.campaigns}<small> حملة محفوظة</small></div><div className="side-row"><span>معدل النقر CTR</span><b>{metrics.ctr.toFixed(2)}%</b></div><div className="side-row"><span>متوسط تكلفة النقرة</span><b>{metrics.clicks ? money.format(metrics.spend/metrics.clicks) : "—"}</b></div><div className="side-row"><span>حالة الربط</span><b className="good">متصل حسب البيانات المقدمة</b></div><div className="notice">الأرقام المعروضة هنا هي الملخص الذي زوّدنا به المستخدم، وليست قراءة مباشرة لحظية من Meta.</div></aside>
    </section>
    <section className="section-head lower"><div><span className="eyebrow">التحكم الآمن</span><h2>أنت صاحب القرار دائماً</h2></div></section>
    <section className="safety"><span>✓</span><div><b>لا تغييرات تلقائية</b><p>لن يتم إيقاف حملة أو تعديل ميزانية أو نشر إعلان دون موافقتك الصريحة.</p></div><span>⌑</span><div><b>تحليل مبني على البيانات</b><p>سيتم تمييز البيانات الناقصة بوضوح ولن نخترع نتائج أو أرقاماً.</p></div></section>
    <footer>At AI © 2026 · منصة عربية لإدارة الحملات الإعلانية بذكاء</footer>
  </main>;
}

function Metric({title,value,hint,icon}:{title:string;value:string;hint:string;icon:string}) {
  return <article className="metric"><div className="metric-top"><span>{title}</span><i>{icon}</i></div><strong>{value}</strong><small>{hint}</small></article>;
}
