'use client';

import { useMemo, useState } from 'react';

type Campaign = {
  businessName?: string; product?: string; campaignName?: string;
  objective?: 'messages' | 'sales' | 'traffic' | 'leads' | 'awareness';
  dailyBudget?: number; country?: string; ageMin?: number; ageMax?: number;
  specialCategory?: string; audienceDescription?: string; adText?: string;
  headline?: string; callToAction?: string; startDate?: string; endDate?: string;
  placements?: string[];
};
type Message = { role: 'user' | 'assistant'; content: string };
type Reel = { id: string; mediaId: string; platform: 'facebook' | 'instagram'; accountName: string; caption: string; permalink: string | null; thumbnail: string | null; createdAt: string | null };

const initialMessage = 'هلا بيك! خلّينا ننشئ حملتك بالمحادثة. اكتب لي شنو المنتج أو الخدمة اللي تريد تعلن عنها، واذكر الميزانية والهدف إذا تعرفه. أنا أجمع الإعدادات وأسألك عن الناقص فقط.';

export default function CampaignStudioForm() {
  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', content: initialMessage }]);
  const [draft, setDraft] = useState('');
  const [campaign, setCampaign] = useState<Campaign>({});
  const [summary, setSummary] = useState('');
  const [ready, setReady] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState('');
  const [reels, setReels] = useState<Reel[]>([]);
  const [reelSource, setReelSource] = useState<'facebook' | 'instagram' | null>(null);
  const [selectedReel, setSelectedReel] = useState<Reel | null>(null);
  const [facebookId, setFacebookId] = useState('');
  const [loadingReels, setLoadingReels] = useState(false);
  const [reelWarning, setReelWarning] = useState('');
  const [creating, setCreating] = useState(false);
  const [campaignId, setCampaignId] = useState('');
  const [adSetId, setAdSetId] = useState('');
  const [adId, setAdId] = useState('');
  const [resultMessage, setResultMessage] = useState('');

  const effectiveReel = useMemo(() => selectedReel || (facebookId.trim() ? {
    id: facebookId.trim(), mediaId: facebookId.trim(), platform: 'facebook' as const,
    accountName: 'Facebook', caption: 'ريلز Facebook محدد يدوياً', permalink: null, thumbnail: null, createdAt: null,
  } : null), [selectedReel, facebookId]);

  async function sendMessage() {
    const text = draft.trim();
    if (!text || thinking) return;
    const next = [...messages, { role: 'user' as const, content: text }];
    setMessages(next); setDraft(''); setThinking(true); setError('');
    try {
      const response = await fetch('/api/campaign-studio/conversation', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ messages: next, campaign }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'تعذر تحليل الرسالة.');
      setCampaign(data.campaign || {});
      setReady(data.ready === true);
      setSummary(data.summary || '');
      setMessages([...next, { role: 'assistant', content: data.reply || 'تمام، كمل لي التفاصيل.' }]);
    } catch (e) {
      setMessages(next);
      setError(e instanceof Error ? e.message : 'حدث خطأ غير متوقع.');
    } finally { setThinking(false); }
  }

  async function loadInstagramReels() {
    setLoadingReels(true); setError(''); setReelWarning('');
    try {
      setReelSource('instagram');
      const response = await fetch('/api/campaign-studio/meta-reels', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'تعذر جلب الريلز.');
      const list = Array.isArray(data.reels) ? data.reels.filter((r: Reel) => r.platform === 'instagram') : [];
      setReels(list);
      setReelWarning((data.warnings || []).join(' '));
      setSelectedReel(null);
      setFacebookId('');
    } catch (e) { setError(e instanceof Error ? e.message : 'تعذر جلب الريلز.'); }
    finally { setLoadingReels(false); }
  }

  async function createEverything() {
    if (!ready || !effectiveReel || creating) return;
    const approved = window.confirm(
      'تأكيد إنشاء الحملة في Meta؟\\n\\n' +
      'الحملة: ' + (campaign.campaignName || '') + '\\n' +
      'الميزانية اليومية: ' + campaign.dailyBudget + ' (بعملة حساب Meta)\\n' +
      'الريل: ' + (effectiveReel.platform === 'instagram' ? 'Instagram' : 'Facebook') + '\\n\\n' +
      'سيتم إنشاء الحملة ومجموعة الإعلانات والإعلان بحالة PAUSED. لن يبدأ الإنفاق. هل توافق؟'
    );
    if (!approved) return;
    setCreating(true); setError(''); setResultMessage('');
    try {
      let currentCampaignId = campaignId;
      let currentAdSetId = adSetId;
      let currentAdId = adId;
      if (!currentCampaignId) {
        const response = await fetch('/api/campaign-studio/create-meta-campaign', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
          body: JSON.stringify({
            confirmCreate: true, campaignName: campaign.campaignName,
            objective: campaign.objective, specialCategory: campaign.specialCategory || 'NONE',
            specialAdCategoryCountry: campaign.country || 'IQ',
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'تعذر إنشاء الحملة. لم نكمل بقية الخطوات.');
        currentCampaignId = data.campaignId;
        setCampaignId(currentCampaignId);
      }
      if (!currentAdSetId) {
        const response = await fetch('/api/campaign-studio/create-meta-adset', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
          body: JSON.stringify({
            confirmCreate: true, campaignId: currentCampaignId,
            name: (campaign.campaignName || 'AT AI') + ' - مجموعة الإعلانات',
            objective: campaign.objective, dailyBudget: campaign.dailyBudget,
            country: campaign.country, ageMin: campaign.ageMin, ageMax: campaign.ageMax,
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'تم إنشاء الحملة، لكن تعذر إنشاء مجموعة الإعلانات. يمكنك إعادة المحاولة دون تكرار الحملة.');
        currentAdSetId = data.adSetId;
        setAdSetId(currentAdSetId);
      }
      if (!currentAdId) {
        const response = await fetch('/api/campaign-studio/create-meta-ad', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
          body: JSON.stringify({
            confirmCreate: true, adSetId: currentAdSetId, postId: effectiveReel.mediaId,
            platform: effectiveReel.platform, name: (campaign.campaignName || 'AT AI') + ' - إعلان الريل',
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'تم إنشاء الحملة والمجموعة، لكن تعذر إنشاء الإعلان. لا تعِد إنشاء الحملة؛ أعد المحاولة بعد معالجة الخطأ.');
        currentAdId = data.adId;
        setAdId(currentAdId);
      }
      setResultMessage('اكتمل إنشاء الحملة ومجموعة الإعلانات والإعلان في Meta. جميعها بحالة PAUSED ولم يبدأ أي إنفاق.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر إكمال إنشاء الحملة.');
    } finally { setCreating(false); }
  }

  return <div className="studioLayout">
    <section className="studioForm">
      <div className="studioSectionTitle">
        <span className="eyebrow">AT AI · CONVERSATIONAL CAMPAIGN BUILDER</span>
        <h2>أنشئ حملتك بالمحادثة</h2>
        <p>اكتب التفاصيل بطريقتك. المساعد يرتب الإعدادات ويطلب الناقص فقط.</p>
      </div>
      <div className="studioBlock" style={{ display: 'grid', gap: 12 }}>
        <div aria-live="polite" style={{ display: 'grid', gap: 12, maxHeight: 520, overflowY: 'auto', padding: 4 }}>
          {messages.map((message, index) => <article key={index} style={{
            justifySelf: message.role === 'user' ? 'end' : 'start',
            maxWidth: '92%', padding: '12px 14px', borderRadius: 16,
            background: message.role === 'user' ? 'var(--accent, #273c75)' : 'var(--surface, rgba(120,130,150,.12))',
            color: message.role === 'user' ? '#fff' : 'inherit', whiteSpace: 'pre-wrap',
          }}>
            <small style={{ display: 'block', opacity: .72, marginBottom: 5 }}>{message.role === 'user' ? 'أنت' : 'AT AI'}</small>
            {message.content}
          </article>)}
          {thinking && <p className="studioHint">AT AI يرتب إعدادات حملتك…</p>}
        </div>
        <form onSubmit={e => { e.preventDefault(); void sendMessage(); }} style={{ display: 'grid', gap: 8 }}>
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={3} maxLength={1400}
            placeholder="مثلاً: أريد حملة رسائل للثوب الراقي، الميزانية 25 ألف دينار يومياً، استهداف بغداد والرجال من 20 إلى 45 سنة…" />
          <button className="primary studioSubmit" type="submit" disabled={thinking || !draft.trim()}>{thinking ? 'جارٍ التحليل…' : 'إرسال للمساعد ←'}</button>
        </form>
        {error && <p className="notice">{error}</p>}
        {ready && <div className="notice"><b>اكتملت المعلومات الأساسية.</b><p>{summary}</p><p>إذا تريد تعديل أي شيء، اكتبه في المحادثة قبل اختيار الريل.</p></div>}
      </div>
    </section>

    <section className="studioOutput">
      {!ready ? <div className="studioEmpty"><div className="studioOrb" aria-hidden="true"><span>✦</span><i /><i /><i /></div><h3>إعدادات حملتك</h3><p>ستظهر هنا بعد أن يجمع المساعد التفاصيل المطلوبة بالمحادثة.</p><small className="studioHint">CONVERSATION FIRST · NO FORMS</small></div> : <>
        <div className="studioPlanHead"><span className="pill successPill">جاهزة للمراجعة</span><h2>{campaign.campaignName}</h2><p>{campaign.businessName} · {campaign.product}</p></div>
        <section className="studioBlock">
          <h3>ملخص الإعدادات المستخرجة</h3>
          <p>{summary}</p>
          <ul>
            <li>الهدف: {campaign.objective}</li>
            <li>الميزانية اليومية: {campaign.dailyBudget} · بعملة حساب Meta المتصل</li>
            <li>الدولة: {campaign.country} · الأعمار: {campaign.ageMin}–{campaign.ageMax}</li>
            {campaign.audienceDescription && <li>الجمهور: {campaign.audienceDescription}</li>}
            {campaign.startDate && <li>تاريخ البدء المطلوب: {campaign.startDate}</li>}
            {campaign.endDate && <li>تاريخ الانتهاء المطلوب: {campaign.endDate}</li>}
          </ul>
        </section>
        <section className="studioBlock">
          <h3>اختيار الريل الإعلاني</h3>
          <p>حدد أنت الفيديو الذي تريد استخدامه. لن يختار AT AI ريلز من تلقاء نفسه.</p>
          <div className="studioSourcePicker" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            <button type="button" className={reelSource === 'facebook' ? 'primary studioSubmit' : 'secondary studioSubmit'}
              disabled={creating || loadingReels} aria-pressed={reelSource === 'facebook'}
              onClick={() => { setReelSource('facebook'); setSelectedReel(null); setReels([]); setReelWarning(''); setFacebookId(''); }}>
              <span>f</span> اختيار من Facebook
            </button>
            <button type="button" className={reelSource === 'instagram' ? 'primary studioSubmit' : 'secondary studioSubmit'}
              disabled={creating || loadingReels} aria-pressed={reelSource === 'instagram'}
              onClick={() => { setReelSource('instagram'); setSelectedReel(null); setFacebookId(''); void loadInstagramReels(); }}>
              <span>◎</span> اختيار من Instagram
            </button>
          </div>
          {reelSource === 'instagram' && <>
            {loadingReels && <p className="studioHint">جارٍ جلب ريلز Instagram المرتبطة…</p>}
            {reelWarning && <p className="notice">{reelWarning}</p>}
            {reels.length > 0 && <div className="studioReelGrid">
              {reels.map(reel => <button type="button" key={reel.id} onClick={() => { setSelectedReel(reel); setFacebookId(''); }}
                className={selectedReel?.id === reel.id ? 'studioReel selected' : 'studioReel'} aria-pressed={selectedReel?.id === reel.id}>
                {reel.thumbnail ? <img src={reel.thumbnail} alt="" /> : <div className="studioReelPlaceholder">▶</div>}
                <span className="studioReelPlatform">Instagram Reels</span><b>{reel.accountName}</b><small>{reel.caption}</small>
                {reel.createdAt && <small>{new Date(reel.createdAt).toLocaleDateString()}</small>}
                {selectedReel?.id === reel.id && <strong>✓ تم الاختيار</strong>}
              </button>)}
            </div>}
            {!loadingReels && reels.length === 0 && !error && <p className="studioHint">لم تظهر ريلز متاحة لهذا الحساب. تحقق من ربط حساب Instagram وصلاحياته.</p>}
          </>}
          {reelSource === 'facebook' && <div className="studioBlock">
            <h3>اختيار ريل Facebook</h3>
            <p>افتح صفحة Facebook المرتبطة واختر الريل الذي تريده، ثم أدخل معرّف منشور الريل بصيغة pageID_postID. واجهة Meta Graph API لا تتيح للتطبيق قراءة قائمة Reels المنشورة تلقائياً؛ لذلك لن أعرض منشورات عادية على أنها Reels.</p>
            <label>معرّف الريل المختار من Facebook<input dir="ltr" value={facebookId} onChange={e => { setFacebookId(e.target.value); setSelectedReel(null); }} placeholder="123456789_987654321" /></label>
            {facebookId && !/^\d{5,30}_\d{5,30}$/.test(facebookId.trim()) && <small className="notice">صيغة المعرّف المطلوبة: أرقام_أرقام</small>}
          </div>}
          {effectiveReel && <p className="notice">الريل المحدد: {effectiveReel.platform === 'instagram' ? 'Instagram' : 'Facebook'} · {effectiveReel.accountName}</p>}
          {effectiveReel?.permalink && <p><a href={effectiveReel.permalink} target="_blank" rel="noreferrer">معاينة الريل على Instagram</a></p>}
        </section>
        <section className="studioBlock">
          <h3>الموافقة النهائية</h3>
          <p>بعد موافقتك سينشئ AT AI الحملة ومجموعة الإعلانات والإعلان باستخدام الريل المحدد. سيتم إبقاء جميع العناصر متوقفة PAUSED؛ لن يبدأ الصرف حتى تشغّلها بنفسك من Meta.</p>
          <button type="button" className="primary studioSubmit" onClick={() => void createEverything()} disabled={!effectiveReel || creating || !!resultMessage}>
            {creating ? 'جارٍ إنشاء عناصر الحملة في Meta…' : resultMessage ? 'اكتمل الإنشاء' : 'مراجعة وموافقة: أنشئ الحملة'}
          </button>
          {resultMessage && <p className="notice">{resultMessage}<br />Campaign: {campaignId}<br />Ad Set: {adSetId}<br />Ad: {adId}</p>}
          {error && <p className="notice">{error}</p>}
        </section>
      </>}
    </section>
  </div>;
}
