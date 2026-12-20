"use client";

import { useCallback, useEffect, useState } from "react";

type Metrics = { spend: number; reach: number; impressions: number; clicks: number; ctr: number; campaigns: number };
type Advice = { summary: string; strengths: string[]; opportunities: string[]; actions: { priority: string; title: string; reason: string }[]; fetchedAt?: string };
type LiveData = { source: string; accountName: string; currency: string; fetchedAt: string; totals: Metrics };

const emptyMetrics: Metrics = { spend: 0, reach: 0, impressions: 0, clicks: 0, ctr: 0, campaigns: 0 };

export default function Home() {
  const [metrics, setMetrics] = useState<Metrics>(emptyMetrics);
  const [accountName, setAccountName] = useState("حساب Meta الإعلاني");
  const [currency, setCurrency] = useState("USD");
  const [fetchedAt, setFetchedAt] = useState("");
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState("");
  const [question, setQuestion] = useState("حلّل أداء الحملات وحدد أفضل فرص زيادة المبيعات مع الحفاظ على الميزانية.");
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadLive = useCallback(async () => {
    setLiveLoading(true);
    setLiveError("");
    try {
      const response = await fetch("/api/meta/live", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر جلب بيانات Meta.");
      const live = data as LiveData;
      setMetrics(live.totals);
      setAccountName(live.accountName || "حساب Meta الإعلاني");
      setCurrency(live.currency || "USD");
      setFetchedAt(live.fetchedAt || "");
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : "تعذر جلب بيانات Meta.");
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLive();
    const timer = window.setInterval(() => void loadLive(), 300000);
    return () => window.clearInterval(timer);
  }, [loadLive]);

  async function analyze() {
    setLoading(true); setError(""); setAdvice(null);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر إكمال التحليل.");
      setAdvice(data);
    } catch (e) { setError(e instanceof Error ? e.message : "حدث خطأ غير متوقع."); }
    finally { setLoading(false); }
  }

  const money = new Intl.NumberFormat("en-US", { style: "currency", currency });
  const updatedLabel = fetchedAt ? new Date(fetchedAt).toLocaleString("ar-IQ") : "لم يتم التحديث بعد";

  return <main className="shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">✦</span><div><b>At AI</b><small>ذكاء إعلاني ينمّي أعمالك</small></div></div>
      <span className={fetchedAt ? "connected" : "connected disconnected"}><i/> {liveLoading ? "جارٍ جلب بيانات Meta…" : fetchedAt ? "متصل ببيانات Meta" : "بانتظار ربط Meta"}</span>
    </header>
    <section className="hero">
      <div><span className="eyebrow">منصة إدارة الإعلانات بالذكاء الاصطناعي</span><h1>قرارات إعلانية أذكى.<br/><em>نتائج أعمال أفضل.</em></h1><p>تابع بيانات حملات Meta، افهم ما يحدث، واكتشف فرص التحسين قبل اتخاذ أي قرار.</p></div>
      <div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="spark">✦</div><span>AT<br/>AI</span></div>
    </section>
    <section className="section-head"><div><span className="eyebrow">نظرة عامة</span><h2>أداء {accountName}</h2></div><span className="period">آخر 30 يوماً</span></section>
    {liveError && <div className="notice error">{liveError} <button className="refresh" onClick={loadLive}>إعادة المحاولة</button></div>}
    <section className="metrics">
      <Metric title="الإنفاق الإعلاني" value={money.format(metrics.spend)} hint="إجمالي الإنفاق خلال الفترة" icon="↗"/>
      <Metric title="الوصول" value={metrics.reach.toLocaleString("en-US")} hint="أشخاص تم الوصول إليهم" icon="◎"/>
      <Metric title="مرات الظهور" value={metrics.impressions.toLocaleString("en-US")} hint="إجمالي مرات الظهور" icon="◫"/>
      <Metric title="النقرات" value={metrics.clicks.toLocaleString("en-US")} hint="إجمالي النقرات" icon="⌁"/>
    </section>
    <div className="live-meta"><span>المصدر: Meta Marketing API</span><span>آخر جلب: {updatedLabel}</span><button className="refresh" onClick={loadLive} disabled={liveLoading}>{liveLoading ? "يتم التحديث…" : "↻ تحديث الآن"}</button></div>
    <section className="workspace">
      <div className="assistant-card"><div className="assistant-title"><div className="ai-icon">✦</div><div><span className="eyebrow">AT AI COPILOT</span><h2>مساعدك التسويقي الذكي</h2></div><span className="beta">تجريبي</span></div>
        <p className="muted">يحلّل المساعد بيانات Meta المحفوظة على الخادم مباشرة، ويقدم توصيات فقط دون تغيير الحملات أو الميزانيات.</p>
        <label htmlFor="question">ما الذي تريد تحليله؟</label><textarea id="question" value={question} onChange={e=>setQuestion(e.target.value)} rows={3}/>
        <button className="primary" onClick={analyze} disabled={loading || !question.trim() || !fetchedAt}>{loading ? "جارٍ تحليل بيانات Meta…" : "✦  حلّل الأداء واقترح التحسينات"}</button>
        {error && <div className="notice error">{error}</div>}
        {advice && <div className="advice"><h3>{advice.summary}</h3><div className="advice-grid"><div><b>نقاط القوة</b>{advice.strengths?.map((x,i)=><p key={i}>✓ {x}</p>)}</div><div><b>فرص التحسين</b>{advice.opportunities?.map((x,i)=><p key={i}>↗ {x}</p>)}</div></div><h4>خطوات مقترحة</h4>{advice.actions?.map((x,i)=><div className="action" key={i}><span>{x.priority}</span><div><b>{x.title}</b><p>{x.reason}</p></div></div>)}</div>}
      </div>
      <aside className="side-card"><span className="eyebrow">مؤشرات الحساب</span><h3>ملخص الحملات</h3><div className="big-number">{metrics.campaigns}<small> حملة</small></div><div className="side-row"><span>معدل النقر CTR</span><b>{metrics.ctr.toFixed(2)}%</b></div><div className="side-row"><span>متوسط تكلفة النقرة</span><b>{metrics.clicks ? money.format(metrics.spend/metrics.clicks) : "—"}</b></div><div className="side-row"><span>حالة الربط</span><b className={fetchedAt ? "good" : ""}>{fetchedAt ? "بيانات مستلمة" : "غير متصل"}</b></div><div className="notice">تتحدث البيانات تلقائياً كل 5 دقائق، وقد تتأخر بعض مؤشرات Meta عن وقت حدوثها.</div></aside>
    </section>
    <section className="section-head lower"><div><span className="eyebrow">التحكم الآمن</span><h2>أنت صاحب القرار دائماً</h2></div></section>
    <section className="safety"><span>✓</span><div><b>لا تغييرات تلقائية</b><p>لن يتم إيقاف حملة أو تعديل ميزانية أو نشر إعلان دون موافقتك الصريحة.</p></div><span>⌑</span><div><b>تحليل مبني على البيانات</b><p>لن نعرض أرقاماً تجريبية على أنها بيانات حقيقية من حسابك.</p></div></section>
    <footer>At AI © 2026 · منصة عربية لإدارة الحملات الإعلانية بذكاء</footer>
  </main>;
}

function Metric({title,value,hint,icon}:{title:string;value:string;hint:string;icon:string}) {
  return <article className="metric"><div className="metric-top"><span>{title}</span><i>{icon}</i></div><strong>{value}</strong><small>{hint}</small></article>;
}
