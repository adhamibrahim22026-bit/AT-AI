'use client';

import { useState } from 'react';
import Image from 'next/image';

type MetaPage = { id: string; name: string };
type MetaPixel = { id: string; name: string };
type Reel = { id: string; mediaId: string; platform: 'facebook' | 'instagram'; accountName: string; caption: string; permalink: string | null; thumbnail: string | null; createdAt: string | null };
export default function MetaAdBuildActions({ campaignId, campaignName, objective }: { campaignId: string; campaignName: string; objective: string }) {
  const [budget, setBudget] = useState('10');
  const [adSetName, setAdSetName] = useState(campaignName + ' - مجموعة 1');
  const [budgetCurrency, setBudgetCurrency] = useState('');
  const [pages, setPages] = useState<MetaPage[]>([]);
  const [pixels, setPixels] = useState<MetaPixel[]>([]);
  const [assetWarnings, setAssetWarnings] = useState<string[]>([]);
  const [selectedPixelId, setSelectedPixelId] = useState('');
  const [selectedPageId, setSelectedPageId] = useState('');
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [country, setCountry] = useState('IQ');
  const [ageMin, setAgeMin] = useState('18');
  const [ageMax, setAgeMax] = useState('65');
  const [adSetId, setAdSetId] = useState('');
  const [adName, setAdName] = useState(campaignName + ' - إعلان 1');
  const [reels, setReels] = useState<Reel[]>([]);
  const [selectedReel, setSelectedReel] = useState<Reel | null>(null);
  const [reelWarnings, setReelWarnings] = useState<string[]>([]);
  const [loadingReels, setLoadingReels] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adId, setAdId] = useState('');

  async function loadMetaAssets() {
    setLoadingAssets(true); setError('');
    try {
      const response = await fetch('/api/campaign-studio/meta-assets', { method: 'GET', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر تحميل صفحات Meta.');
      const available = Array.isArray(result.pages) ? result.pages as MetaPage[] : [];
      const availablePixels = Array.isArray(result.pixels) ? result.pixels as MetaPixel[] : [];
      setPixels(availablePixels);
      setAssetWarnings(Array.isArray(result.warnings) ? result.warnings.filter((warning: unknown): warning is string => typeof warning === 'string') : []);
      setSelectedPixelId((current) => availablePixels.some((pixel) => pixel.id === current) ? current : availablePixels.length === 1 ? availablePixels[0].id : '');
      setPages(available);
      setSelectedPageId((current) => available.some((page) => page.id === current) ? current : available.length === 1 ? available[0].id : '');
      if (!available.length) setError((result.warnings || ['لا توجد صفحات Facebook متاحة.'])[0]);
    } catch (e) { setError(e instanceof Error ? e.message : 'تعذر تحميل صفحات Meta.'); }
    finally { setLoadingAssets(false); }
  }

  async function loadReels() {
    setLoadingReels(true); setError('');
    try {
      const response = await fetch('/api/campaign-studio/meta-reels', { method: 'GET', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر تحميل ريلز Meta.');
      setReels(Array.isArray(result.reels) ? result.reels : []);
      setReelWarnings(Array.isArray(result.warnings) ? result.warnings : []);
      setSelectedReel(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'تعذر تحميل الريلز.'); }
    finally { setLoadingReels(false); }
  }

  async function createAdSet() {
    if (!selectedPageId) { setError('حمّل صفحات Meta واختر صفحة Facebook قبل إنشاء مجموعة الإعلانات.'); return; }
    if (objective === 'sales' && !selectedPixelId) { setError('حمّل Meta Pixel واختر Pixel مرتبطاً بالحساب الإعلاني قبل إنشاء مجموعة المبيعات.'); return; }
    if (!window.confirm('إنشاء مجموعة إعلانات متوقفة؟ الميزانية بعملة حساب Meta، ولن يبدأ الإنفاق.')) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/campaign-studio/create-meta-adset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ confirmCreate: true, campaignId, name: adSetName.trim(), objective, dailyBudget: budget, country, pageId: selectedPageId, pixelId: selectedPixelId, ageMin: Number(ageMin), ageMax: Number(ageMax) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر إنشاء مجموعة الإعلانات.');
      setAdSetId(result.adSetId);
      setBudgetCurrency(result.currency || '');
      if (result.persistenceWarning) setError(result.persistenceWarning);
    } catch (e) { setError(e instanceof Error ? e.message : 'حدث خطأ.'); }
    finally { setBusy(false); }
  }

  async function createAd() {
    if (!selectedReel) { setError('اختر ريلز من Meta أولاً.'); return; }
    if (!window.confirm('إنشاء إعلان باستخدام الريل المحدد؟ سيبقى متوقفاً ولن يبدأ الإنفاق.')) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/campaign-studio/create-meta-ad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ confirmCreate: true, adSetId, postId: selectedReel.mediaId, platform: selectedReel.platform, name: adName }) });
      const result = await response.json();
      if (!response.ok) {
        const meta = result.metaError;
        const diagnostic = meta ? [
          meta.error_user_title,
          meta.error_user_msg || meta.message,
          meta.code !== undefined ? `Meta code: ${meta.code}` : null,
          meta.error_subcode !== undefined ? `Subcode: ${meta.error_subcode}` : null,
          meta.type ? `Type: ${meta.type}` : null,
          meta.stage ? `Stage: ${meta.stage === 'video_upload' ? 'نقل فيديو Instagram إلى Facebook' : meta.stage === 'creative' ? 'إنشاء المادة الإعلانية' : 'إنشاء الإعلان'}` : null,
          meta.fbtrace_id ? `Trace: ${meta.fbtrace_id}` : null,
        ].filter(Boolean).join(' · ') : '';
        throw new Error([result.error || 'تعذر إنشاء الإعلان.', diagnostic].filter(Boolean).join(' — '));
      }
      setAdId(result.adId);
    } catch (e) { setError(e instanceof Error ? e.message : 'حدث خطأ.'); }
    finally { setBusy(false); }
  }

  return <div className="studioBlock">
    <h3>استكمال مجموعة الإعلانات والإعلان</h3>
    <p>هذه الخطوة تنشئ مجموعة إعلانات متوقفة داخل الحملة. الميزانية اليومية بعملة حساب Meta المتصل.</p>
    <label>صفحة Facebook التي ستمثل كائن الترويج</label>
    <button type="button" className="secondary studioSubmit" disabled={loadingAssets || busy} onClick={loadMetaAssets}>{loadingAssets ? 'جارٍ تحميل صفحات Meta…' : pages.length ? 'تحديث صفحات Meta' : 'تحميل صفحات Facebook من Meta'}</button>
    {pages.length > 0 && <label>اختر صفحة Facebook<select value={selectedPageId} onChange={e => setSelectedPageId(e.target.value)} required><option value="">اختر الصفحة…</option>{pages.map(page => <option key={page.id} value={page.id}>{page.name} · {page.id}</option>)}</select></label>}
    {assetWarnings.map((warning, index) => <p className="notice" key={index}>{warning}</p>)}
    {objective === 'sales' && <label>Meta Pixel المرتبط بالحساب الإعلاني
      <select value={selectedPixelId} onChange={e => setSelectedPixelId(e.target.value)} required>
        <option value="">اختر Meta Pixel…</option>
        {pixels.map(pixel => <option key={pixel.id} value={pixel.id}>{pixel.name} · {pixel.id}</option>)}
      </select>
      {pixels.length === 0 && <small>اضغط «تحميل صفحات Facebook من Meta» لجلب Pixels المتاحة للحساب الإعلاني.</small>}
    </label>}
        <label>اسم مجموعة الإعلانات<input value={adSetName} onChange={e => setAdSetName(e.target.value)} maxLength={120} required /></label>
    <div className="studioFields">
      <label>الميزانية اليومية ({budgetCurrency || 'عملة حساب Meta'})<input type="number" min="0.001" max="10000" step="0.001" value={budget} onChange={e => setBudget(e.target.value)} /></label>
      <label>الدولة (رمز ISO-2)<input value={country} maxLength={2} onChange={e => setCountry(e.target.value.toUpperCase())} /></label>
    </div>
    <div className="studioFields">
      <label>أقل عمر<input type="number" min="18" max="65" value={ageMin} onChange={e => setAgeMin(e.target.value)} /></label>
      <label>أعلى عمر<input type="number" min="18" max="65" value={ageMax} onChange={e => setAgeMax(e.target.value)} /></label>
    </div>
    <button type="button" className="primary studioSubmit" disabled={busy || !!adSetId} onClick={createAdSet}>{busy ? 'جارٍ التنفيذ…' : adSetId ? 'تم إنشاء مجموعة الإعلانات' : 'إنشاء مجموعة إعلانات متوقفة'}</button>
    {adSetId && <>
      <p>تم إنشاء المجموعة بحالة PAUSED · الميزانية: {budget} {budgetCurrency}. معرّف المجموعة: <b dir="ltr">{adSetId}</b></p>
      <div className="studioBlock">
        <h3>اختيار ريلز Instagram من Meta</h3>
        <p>اجلب ريلز Instagram المنشورة من حساباتك الاحترافية المرتبطة بـ Meta، ثم اختر الفيديو الذي تريد ترويجه. استعراض قائمة Facebook Reels غير متاح عبر Graph API حالياً؛ لن نعرض منشورات Facebook العادية على أنها Reels.</p>
        <button type="button" className="primary studioSubmit" disabled={loadingReels || busy} onClick={loadReels}>{loadingReels ? 'جارٍ جلب الريلز من Meta…' : reels.length ? 'تحديث قائمة الريلز من Meta' : 'اختيار ريلز Instagram من Meta'}</button>
        {reelWarnings.map((warning, i) => <p className="notice" key={i}>{warning}</p>)}
        {reels.length > 0 && <div className="studioReelGrid">
          {reels.map(reel => <button type="button" key={reel.platform + ':' + reel.id} onClick={() => setSelectedReel(reel)} className={selectedReel?.id === reel.id && selectedReel.platform === reel.platform ? 'studioReel selected' : 'studioReel'} aria-pressed={selectedReel?.id === reel.id && selectedReel.platform === reel.platform}>
            {reel.thumbnail ? <Image src={reel.thumbnail} alt="" width={300} height={533} unoptimized /> : <div className="studioReelPlaceholder">▶</div>}
            <span className="studioReelPlatform">{reel.platform === 'facebook' ? 'Facebook Reels' : 'Instagram Reels'}</span>
            <b>{reel.accountName}</b>
            <small>{reel.caption}</small>
            {reel.createdAt && <small>{new Date(reel.createdAt).toLocaleDateString()}</small>}
            {selectedReel?.id === reel.id && selectedReel.platform === reel.platform && <strong>✓ تم الاختيار</strong>}
          </button>)}
        </div>}
        {!loadingReels && reels.length === 0 && <p>اضغط «اختيار ريلز من Meta» لجلب المحتوى. إذا لم تظهر ريلز Instagram، تحقق من صلاحية instagram_basic وربط الحساب الاحترافي بصفحة Meta.</p>}
        {selectedReel && <p className="notice">الريل المختار: {selectedReel.platform === 'facebook' ? 'Facebook' : 'Instagram'} · {selectedReel.accountName}</p>}
        {selectedReel?.permalink && <p><a href={selectedReel.permalink} target="_blank" rel="noreferrer">معاينة الريل على Meta</a></p>}
      </div>
      <label>اسم الإعلان<input value={adName} onChange={e => setAdName(e.target.value)} maxLength={120} /></label>
      <button type="button" className="primary studioSubmit" disabled={busy || !!adId || !selectedReel} onClick={createAd}>{busy ? 'جارٍ التنفيذ…' : adId ? 'تم إنشاء الإعلان' : 'إنشاء إعلان من الريل المحدد'}</button>
    </>}
    {adId && <p className="notice">تم إنشاء الإعلان بحالة PAUSED. معرّف الإعلان: <b dir="ltr">{adId}</b>. لن يبدأ الإنفاق حتى تشغيله لاحقاً بموافقة منفصلة.</p>}
    {error && <p className="notice">{error}</p>}
  </div>;
}
