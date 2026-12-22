import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import DashboardShell from '@/components/dashboard-shell';
import LiveMetaPanel from '@/components/live-meta-panel';
export default async function AnalyticsPage() {
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect('/login');
 const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).limit(1).maybeSingle();
 const [connectionsResult, rowsResult] = workspace ? await Promise.all([
   supabase.from('meta_connections').select('id,status').eq('workspace_id',workspace.id),
   supabase.from('campaigns').select('spend,impressions,clicks,reach,ctr,currency').eq('workspace_id',workspace.id),
 ]) : [{data:[] as any[]},{data:[] as any[]}];
 const connected=(connectionsResult.data||[]).some(c=>c.status==='connected');
 const list=rowsResult.data||[]; const spend=list.reduce((n,c)=>n+Number(c.spend||0),0); const reach=list.reduce((n,c)=>n+Number(c.reach||0),0); const impressions=list.reduce((n,c)=>n+Number(c.impressions||0),0); const clicks=list.reduce((n,c)=>n+Number(c.clicks||0),0);
 return <DashboardShell active="analytics" title="التحليلات" subtitle="قراءة أداء الحملات ومؤشرات الحساب الإعلاني." email={user.email}>
 <div className="overviewStats analyticsStats"><article className="panel"><span>إجمالي الإنفاق المسجل</span><strong>{spend.toFixed(2)} {list[0]?.currency||'USD'}</strong></article><article className="panel"><span>الوصول</span><strong>{reach.toLocaleString('en-US')}</strong></article><article className="panel"><span>مرات الظهور</span><strong>{impressions.toLocaleString('en-US')}</strong></article><article className="panel"><span>النقرات</span><strong>{clicks.toLocaleString('en-US')}</strong></article></div>
 {connected?<LiveMetaPanel/>:<section className="panel emptyState"><span>▥</span><h3>التحليلات المباشرة غير متاحة بعد</h3><p>اربط حساب Meta لقراءة أحدث مؤشرات الأداء مباشرة.</p><a className="primary" href="/dashboard/accounts">ربط حساب Meta ←</a></section>}
 </DashboardShell>;
}
