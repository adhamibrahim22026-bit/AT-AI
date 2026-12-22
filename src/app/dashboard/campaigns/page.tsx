import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import DashboardShell from '@/components/dashboard-shell';
export default async function CampaignsPage() {
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect('/login');
 const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).limit(1).maybeSingle();
 const {data:campaigns}=workspace?await supabase.from('campaigns').select('id,name,status,objective,spend,impressions,clicks,reach,ctr,currency,updated_at').eq('workspace_id',workspace.id).order('updated_at',{ascending:false}).limit(100):{data:[]};
 const rows=campaigns||[];
 return <DashboardShell active="campaigns" title="الحملات الإعلانية" subtitle="كل حملاتك في صفحة مستقلة." email={user.email}>
 <div className="pageIntro"><div><h2>إدارة الحملات</h2><p>الحملات المحفوظة في مساحة العمل، مع مؤشرات الأداء الأساسية.</p></div><div className="actions"><form action="/api/meta/sync" method="post"><button className="primary" type="submit">↻ مزامنة حملات Meta</button></form><a className="secondary" href="/dashboard/campaign-studio">✦ إنشاء حملة</a></div></div>
 <section className="panel"><div className="panelTitle"><h3>قائمة الحملات</h3><span className="pill neutral">{rows.length} حملة</span></div>
 {rows.length?<div className="tableWrap"><table><thead><tr><th>الحملة</th><th>الهدف</th><th>الحالة</th><th>الإنفاق</th><th>الوصول</th><th>مرات الظهور</th><th>النقرات</th><th>CTR</th></tr></thead><tbody>{rows.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.objective||'—'}</td><td>{c.status}</td><td>{Number(c.spend||0).toFixed(2)} {c.currency||'USD'}</td><td>{Number(c.reach||0).toLocaleString('en-US')}</td><td>{Number(c.impressions||0).toLocaleString('en-US')}</td><td>{Number(c.clicks||0).toLocaleString('en-US')}</td><td>{Number(c.ctr||0).toFixed(2)}%</td></tr>)}</tbody></table></div>:<div className="emptyState"><span>▤</span><h3>لا توجد حملات محفوظة</h3><p>اربط حساب Meta ثم اضغط مزامنة حملات Meta لجلب حملاتك.</p><a className="primary" href="/dashboard/accounts">الانتقال إلى الحسابات ←</a></div>}
 </section></DashboardShell>;
}
