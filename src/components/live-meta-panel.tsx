'use client';

import { useCallback, useEffect, useState } from 'react';

type Campaign = {
  id: string; name: string; status: string; objective: string;
  dailyBudget: number | null; lifetimeBudget: number | null;
  spend: number; impressions: number; clicks: number; reach: number;
  ctr: number; cpc: number; cpm: number;
};
type LiveData = {
  source: string; accountName: string; accountId: string; currency: string;
  period: string; fetchedAt: string; refreshAfterSeconds: number;
  totals: { spend: number; impressions: number; clicks: number; reach: number; ctr: number; campaigns: number };
  campaigns: Campaign[];
};

const number = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
const money = (value: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
const statusLabel = (status: string) => ({ ACTIVE: 'نشطة', PAUSED: 'متوقفة', DELETED: 'محذوفة', ARCHIVED: 'مؤرشفة', IN_PROCESS: 'قيد المعالجة', WITH_ISSUES: 'توجد مشكلة' } as Record<string, string>)[status] || status;

export default function LiveMetaPanel() {
  const [data, setData] = useState<LiveData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastChecked, setLastChecked] = useState('');

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/meta/live', { method: 'GET', cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر جلب بيانات Meta.');
      setData(result as LiveData);
      setLastChecked(new Date().toISOString());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'حدث خطأ أثناء الاتصال بـ Meta.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(true), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return <section className="liveMeta">
    <div className="liveHead">
      <div><span className="eyebrow">قراءة مباشرة من Meta</span><h2>بيانات الحساب الإعلاني</h2><p>{data?.accountName || 'حساب Meta'} · آخر 30 يوماً</p></div>
      <div className="liveControls"><span className="liveState"><i/> {data ? 'متصل مباشرة' : loading ? 'جارٍ الاتصال' : 'بانتظار الاتصال'}</span><button type="button" className="secondary" onClick={() => void refresh()} disabled={loading}>↻ تحديث الآن</button></div>
    </div>
    <div className="liveMetaNote">المصدر: Meta Marketing API · يتم التحديث تلقائياً كل 60 ثانية · لا يتم تعديل أي حملة.</div>
    {error && <div className="notice">{error} <button type="button" onClick={() => void refresh()}>إعادة المحاولة</button></div>}
    {loading && !data ? <div className="liveLoading">جارٍ جلب أحدث البيانات من Meta…</div> : data ? <>
      <div className="liveStats">
        <article><span>الإنفاق</span><strong>{money(data.totals.spend, data.currency)}</strong></article>
        <article><span>الوصول</span><strong>{number(data.totals.reach)}</strong></article>
        <article><span>مرات الظهور</span><strong>{number(data.totals.impressions)}</strong></article>
        <article><span>النقرات</span><strong>{number(data.totals.clicks)}</strong></article>
        <article><span>معدل النقر CTR</span><strong>{data.totals.ctr.toFixed(2)}%</strong></article>
        <article><span>الحملات</span><strong>{number(data.totals.campaigns)}</strong></article>
      </div>
      <div className="liveTableWrap"><table className="liveTable"><thead><tr><th>الحملة</th><th>الحالة</th><th>الصرف</th><th>الوصول</th><th>الظهور</th><th>النقرات</th><th>CTR</th></tr></thead>
        <tbody>{data.campaigns.map(c => <tr key={c.id}><td>{c.name}</td><td><span className={c.status === 'ACTIVE' ? 'liveCampaignActive' : 'liveCampaignStatus'}>{statusLabel(c.status)}</span></td><td>{money(c.spend, data.currency)}</td><td>{number(c.reach)}</td><td>{number(c.impressions)}</td><td>{number(c.clicks)}</td><td>{c.ctr.toFixed(2)}%</td></tr>)}</tbody>
      </table></div>
      <div className="liveFoot"><span>آخر قراءة ناجحة: {new Date(data.fetchedAt).toLocaleString('ar-IQ')}</span><span>تم التحقق: {lastChecked ? new Date(lastChecked).toLocaleTimeString('ar-IQ') : '—'}</span></div>
    </> : <div className="liveLoading">لا توجد بيانات للعرض حالياً.</div>}
  </section>;
}
