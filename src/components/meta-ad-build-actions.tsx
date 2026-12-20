'use client';

import { useState } from 'react';

export default function MetaAdBuildActions({ campaignId, campaignName, objective }: { campaignId: string; campaignName: string; objective: string }) {
  const [budget, setBudget] = useState('10');
  const [country, setCountry] = useState('IQ');
  const [ageMin, setAgeMin] = useState('18');
  const [ageMax, setAgeMax] = useState('65');
  const [adSetId, setAdSetId] = useState('');
  const [postId, setPostId] = useState('');
  const [adName, setAdName] = useState(campaignName + ' - إعلان 1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adId, setAdId] = useState('');

  async function createAdSet() {
    if (!window.confirm('إنشاء مجموعة إعلانات متوقفة؟ الميزانية بعملة حساب Meta، ولن يبدأ الإنفاق.')) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/campaign-studio/create-meta-adset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ confirmCreate: true, campaignId, name: (campaignName + ' - مجموعة 1').slice(0, 120), objective, dailyBudget: budget, country, ageMin: Number(ageMin), ageMax: Number(ageMax) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر إنشاء مجموعة الإعلانات.');
      setAdSetId(result.adSetId);
    } catch (e) { setError(e instanceof Error ? e.message : 'حدث خطأ.'); }
    finally { setBusy(false); }
  }

  async function createAd() {
    if (!window.confirm('إنشاء إعلان من منشور الصفحة المحدد؟ سيبقى متوقفاً ولن يبدأ الإنفاق.')) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/campaign-studio/create-meta-ad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ confirmCreate: true, adSetId, postId, name: adName }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر إنشاء الإعلان.');
      setAdId(result.adId);
    } catch (e) { setError(e instanceof Error ? e.message : 'حدث خطأ.'); }
    finally { setBusy(false); }
  }

  return <div className="studioBlock">
    <h3>استكمال مجموعة الإعلانات والإعلان</h3>
    <p>هذه الخطوة تنشئ مجموعة إعلانات متوقفة داخل الحملة. الميزانية اليومية بعملة حساب Meta المتصل.</p>
    <div className="studioFields">
      <label>الميزانية اليومية<input type="number" min="1" max="10000" step="0.01" value={budget} onChange={e => setBudget(e.target.value)} /></label>
      <label>الدولة (رمز ISO-2)<input value={country} maxLength={2} onChange={e => setCountry(e.target.value.toUpperCase())} /></label>
    </div>
    <div className="studioFields">
      <label>أقل عمر<input type="number" min="18" max="65" value={ageMin} onChange={e => setAgeMin(e.target.value)} /></label>
      <label>أعلى عمر<input type="number" min="18" max="65" value={ageMax} onChange={e => setAgeMax(e.target.value)} /></label>
    </div>
    <button type="button" className="primary studioSubmit" disabled={busy || !!adSetId} onClick={createAdSet}>{busy ? 'جارٍ التنفيذ…' : adSetId ? 'تم إنشاء مجموعة الإعلانات' : 'إنشاء مجموعة إعلانات متوقفة'}</button>
    {adSetId && <><p>معرّف مجموعة الإعلانات: <b dir="ltr">{adSetId}</b></p><p>لإنشاء الإعلان، أدخل معرّف منشور Facebook الموجود بصيغة PAGE_ID_POST_ID. لن ننشئ محتوى مرئياً جديداً في هذه الخطوة.</p>
      <label>اسم الإعلان<input value={adName} onChange={e => setAdName(e.target.value)} maxLength={120} /></label>
      <label>معرّف منشور Facebook<input dir="ltr" value={postId} onChange={e => setPostId(e.target.value.trim())} placeholder="PAGE_ID_POST_ID" /></label>
      <button type="button" className="primary studioSubmit" disabled={busy || !!adId || !postId.trim()} onClick={createAd}>{busy ? 'جارٍ التنفيذ…' : adId ? 'تم إنشاء الإعلان' : 'إنشاء إعلان متوقف'}</button>
    </>}
    {adId && <p className="notice">تم إنشاء الإعلان بحالة PAUSED. معرّف الإعلان: <b dir="ltr">{adId}</b>. لن يبدأ الإنفاق حتى تشغيله لاحقاً بموافقة منفصلة.</p>}
    {error && <p className="notice">{error}</p>}
  </div>;
}
