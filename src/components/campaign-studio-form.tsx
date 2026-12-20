'use client';

import { useState } from 'react';

type Plan = {
  campaignName?: string;
  objectiveLabel?: string;
  metaObjectiveSuggestion?: string;
  strategy?: string;
  audience?: string[];
  budgetPlan?: string;
  placements?: string[];
  creatives?: { format?: string; concept?: string; prompt?: string }[];
  adCopies?: { label?: string; primaryText?: string; headline?: string; description?: string; callToAction?: string }[];
  tests?: string[];
  risks?: string[];
  launchChecklist?: string[];
};

export default function CampaignStudioForm() {
  const [businessName, setBusinessName] = useState('الثوب الراقي');
  const [product, setProduct] = useState('');
  const [objective, setObjective] = useState('messages');
  const [dailyBudget, setDailyBudget] = useState('10');
  const [currency, setCurrency] = useState('USD');
  const [location, setLocation] = useState('العراق');
  const [audience, setAudience] = useState('');
  const [offer, setOffer] = useState('');
  const [destination, setDestination] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setPlan(null);
    try {
      const response = await fetch('/api/campaign-studio/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ businessName, product, objective, dailyBudget, currency, location, audience, offer, destination })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر إنشاء الخطة.');
      setPlan(result.plan as Plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'حدث خطأ غير متوقع.');
    } finally {
      setLoading(false);
    }
  }

  return <div className="studioLayout">
    <form className="studioForm" onSubmit={generate}>
      <div className="studioSectionTitle"><span className="eyebrow">AI CAMPAIGN BUILDER</span><h2>خلّ الذكاء الاصطناعي يجهز حملتك</h2><p>أدخل تفاصيل نشاطك، وسيجهز At AI استراتيجية ونصوصاً وأفكاراً إبداعية للمراجعة.</p></div>
      <label>اسم النشاط التجاري<input value={businessName} onChange={e => setBusinessName(e.target.value)} maxLength={100} required /></label>
      <label>ما المنتج أو الخدمة التي تريد الإعلان عنها؟<textarea value={product} onChange={e => setProduct(e.target.value)} rows={3} maxLength={500} placeholder="مثال: ثياب رجالية فاخرة، الخامة، المميزات، الفئة السعرية..." required /></label>
      <div className="studioFields">
        <label>هدف الحملة<select value={objective} onChange={e => setObjective(e.target.value)}><option value="messages">زيادة رسائل العملاء</option><option value="sales">المبيعات والتحويلات</option><option value="traffic">زيارات الموقع</option><option value="leads">جمع بيانات العملاء</option><option value="awareness">زيادة الوعي بالعلامة</option></select></label>
        <label>الميزانية اليومية<input type="number" min="1" max="10000" step="0.01" value={dailyBudget} onChange={e => setDailyBudget(e.target.value)} required /></label>
      </div>
      <div className="studioFields">
        <label>العملة<select value={currency} onChange={e => setCurrency(e.target.value)}><option value="USD">USD — دولار</option><option value="IQD">IQD — دينار عراقي</option><option value="SAR">SAR — ريال سعودي</option><option value="AED">AED — درهم إماراتي</option></select></label>
        <label>الموقع الجغرافي<input value={location} onChange={e => setLocation(e.target.value)} maxLength={120} placeholder="العراق، بغداد..." /></label>
      </div>
      <label>الجمهور المستهدف (اختياري)<textarea value={audience} onChange={e => setAudience(e.target.value)} rows={2} maxLength={300} placeholder="العمر، الاهتمامات، نوع العميل..." /></label>
      <label>العرض أو الميزة التنافسية (اختياري)<input value={offer} onChange={e => setOffer(e.target.value)} maxLength={250} placeholder="توصيل مجاني، عرض محدود، ضمان..." /></label>
      <label>رابط الموقع أو صفحة المنتج (اختياري)<input dir="ltr" type="url" value={destination} onChange={e => setDestination(e.target.value)} maxLength={500} placeholder="https://example.com" /></label>
      <button className="primary studioSubmit" type="submit" disabled={loading || !product.trim()}>{loading ? 'جارٍ إعداد الاستراتيجية والنصوص…' : '✦ أنشئ خطة حملتي بالذكاء الاصطناعي'}</button>
      {error && <div className="notice">{error}</div>}
      <p className="studioSafety">هذه مسودة فقط. لا يتم إنشاء إعلان في Meta ولا صرف أي ميزانية من هذه الصفحة.</p>
    </form>
    <section className="studioOutput">
      {!plan ? <div className="studioEmpty"><div>✦</div><h3>مساحة إعداد حملتك</h3><p>بعد إدخال تفاصيل المنتج، ستظهر هنا الاستراتيجية والجمهور المقترح والنصوص وأفكار الصور والفيديو وخطة الاختبار.</p></div> : <>
        <div className="studioPlanHead"><span className="pill successPill">مسودة للمراجعة فقط</span><h2>{plan.campaignName || 'خطة الحملة المقترحة'}</h2><p>{plan.objectiveLabel} · اقتراح هدف Meta: {plan.metaObjectiveSuggestion}</p></div>
        <section className="studioBlock"><h3>الاستراتيجية</h3><p>{plan.strategy}</p><p>{plan.budgetPlan}</p></section>
        <section className="studioBlock"><h3>الجمهور المقترح</h3><ul>{(plan.audience || []).map((v,i)=><li key={i}>{v}</li>)}</ul></section>
        <section className="studioBlock"><h3>أماكن الظهور</h3><ul>{(plan.placements || []).map((v,i)=><li key={i}>{v}</li>)}</ul></section>
        <section className="studioBlock"><h3>النصوص الإعلانية</h3>{(plan.adCopies || []).map((ad,i)=><article className="copyCard" key={i}><b>{ad.label || `النسخة ${i+1}`}</b><p>{ad.primaryText}</p><strong>{ad.headline}</strong><small>{ad.description}</small><span>الدعوة للإجراء: {ad.callToAction}</span></article>)}</section>
        <section className="studioBlock"><h3>أفكار الصور والفيديو</h3>{(plan.creatives || []).map((c,i)=><article className="copyCard" key={i}><b>{c.format}</b><p>{c.concept}</p><small>{c.prompt}</small></article>)}</section>
        <section className="studioBlock"><h3>اختبارات مقترحة</h3><ul>{(plan.tests || []).map((v,i)=><li key={i}>{v}</li>)}</ul></section>
        <section className="studioBlock"><h3>ملاحظات وسياسات</h3><ul>{(plan.risks || []).map((v,i)=><li key={i}>{v}</li>)}</ul></section>
        <section className="studioBlock"><h3>قائمة ما قبل الإطلاق</h3><ul>{(plan.launchChecklist || []).map((v,i)=><li key={i}>{v}</li>)}</ul></section>
        <div className="notice">لم يتم إنشاء الحملة أو إرسال أي شيء إلى Meta. المرحلة التالية هي ربط المسودة بحسابك ثم معاينة إعدادات Meta قبل طلب موافقتك على النشر.</div>
      </>}
    </section>
  </div>;
}
