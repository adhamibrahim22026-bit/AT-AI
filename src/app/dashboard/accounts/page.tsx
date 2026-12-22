import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import DashboardShell from '@/components/dashboard-shell';
export default async function AccountsPage() {
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect('/login');
 const {data:workspace}=await supabase.from('workspaces').select('id').eq('owner_id',user.id).limit(1).maybeSingle();
 const {data:connections}=workspace?await supabase.from('meta_connections').select('id,account_name,meta_account_id,status,token_expires_at,created_at,meta_assets').eq('workspace_id',workspace.id).order('created_at',{ascending:false}):{data:[]};
 return <DashboardShell active="accounts" title="الحسابات المتصلة" subtitle="إدارة حسابات Meta وFacebook وInstagram." email={user.email}>
 <section className="welcome"><div><span className="eyebrow">الاتصالات والتكاملات</span><h2>{connections?.some(c=>c.status==='connected')?'حساب Meta متصل':'اربط حساب Meta للبدء'}</h2><p>تظهر هنا الحسابات التي ربطتها بمساحة العمل. يتم تخزين بيانات الاتصال الحساسة على الخادم.</p><div className="actions"><a className="primary" href="/api/meta/login">ربط أو إعادة ربط Meta ←</a><form action="/api/meta/sync" method="post"><button className="secondary" type="submit">مزامنة الحملات الآن</button></form></div></div><span className="welcomeIcon">◎</span></section>
 <section className="panel"><div className="panelTitle"><h3>الحسابات المرتبطة</h3><span className="pill neutral">{connections?.length||0} اتصال</span></div>
 {connections?.length?connections.map(c=><article className="accountCard" key={c.id}><div className="accountCardTop"><div><h3>{c.account_name||'حساب Meta'}</h3><p>رقم الحساب الإعلاني: {c.meta_account_id||'—'}</p></div><span className={c.status==='connected'?'pill successPill':'pill neutral'}>{c.status==='connected'?'متصل':c.status}</span></div><div className="accountAssets"><span>Facebook Pages: {c.meta_assets?.pages?.length||0}</span><span>Instagram: {c.meta_assets?.instagram_accounts?.length||0}</span></div>{c.meta_assets?.instagram_accounts?.length>0&&<p>حسابات Instagram: {c.meta_assets.instagram_accounts.map((a:any)=>a.username).filter(Boolean).join('، ')}</p>}</article>):<div className="emptyState"><span>◎</span><h3>لا توجد حسابات متصلة</h3><p>ابدأ بربط حساب Meta لعرض أصولك الإعلانية.</p><a className="primary" href="/api/meta/login">ربط Meta الآن ←</a></div>}
 </section></DashboardShell>;
}
