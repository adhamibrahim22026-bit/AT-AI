import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import DashboardShell from '@/components/dashboard-shell';
import { DashboardFeatureCard, DashboardFeatureArt } from '@/components/DashboardFeatureArt';

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ connected?: string; synced?: string; error?: string; detail?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  let { data: workspace } = await supabase.from('workspaces').select('id,name').eq('owner_id', user.id).limit(1).maybeSingle();
  if (!workspace) {
    const created = await supabase.from('workspaces').insert({ name: 'مساحة الثوب الراقي', owner_id: user.id }).select('id,name').single();
    if (!created.error) workspace = created.data;
  }
  const [connectionsResult, campaignCountResult] = workspace ? await Promise.all([
    supabase.from('meta_connections').select('id,status,account_name').eq('workspace_id', workspace.id).order('created_at', { ascending: false }),
    supabase.from('campaigns').select('id', { count: 'exact', head: true }).eq('workspace_id', workspace.id),
  ]) : [{ data: [] as any[] }, { count: 0 }];
  const connections = connectionsResult.data || [];
  const campaignCount = campaignCountResult.count;
  const connected = connections.some((c: any) => c.status === 'connected');
  const cards = [
    { href: '/dashboard/campaigns', kind: 'campaigns' as const, title: 'الحملات الإعلانية', desc: 'استعرض حملاتك وحالاتها ونتائجها.' },
    { href: '/dashboard/accounts', kind: 'accounts' as const, title: 'الحسابات المتصلة', desc: 'إدارة ربط Facebook وInstagram وMeta.' },
    { href: '/dashboard/analytics', kind: 'analytics' as const, title: 'التحليلات', desc: 'تابع الإنفاق والوصول والنقرات ومؤشرات الأداء.' },
    { href: '/dashboard/assistant', kind: 'assistant' as const, title: 'مساعد At AI', desc: 'اطلب تحليلاً وتوصيات تسويقية ذكية.' },
    { href: '/dashboard/campaign-studio', kind: 'studio' as const, title: 'استوديو الحملات', desc: 'أنشئ خطة ومحتوى لحملتك الإعلانية.' },
  ];
  return <DashboardShell active="overview" title="نظرة عامة" subtitle="مساحة عملك الإعلانية في At AI." email={user.email}>
    {params.connected === 'meta' && <div className="successNotice">تم ربط حساب Meta وحفظ الاتصال المشفّر بنجاح.</div>}
    {params.synced && <div className="successNotice">اكتملت المزامنة: {params.synced} حملة.</div>}
    {params.error && <div className="notice">تعذر إكمال العملية ({params.error}). {params.detail || 'تحقق من إعدادات Meta ثم أعد المحاولة.'}</div>}
    <section className="welcome">
      <div><span className="eyebrow">مركز إدارة الإعلانات</span><h2>{connected ? 'حساب Meta متصل' : 'ابدأ بربط حساب Meta'}</h2>
      <p>{connected ? 'حسابك متصل. انتقل إلى الصفحات المخصصة لإدارة الحملات والتحليلات.' : 'اربط Facebook وInstagram والحساب الإعلاني لعرض بياناتك الحقيقية وإدارة عملك من مكان واحد.'}</p>
      <div className="actions"><Link className="primary" href={connected ? '/dashboard/accounts' : '/api/meta/login'}>{connected ? 'إدارة الحسابات المتصلة ←' : 'ربط Facebook وInstagram ←'}</Link><Link className="secondary" href="/dashboard/campaign-studio">✦ فتح استوديو الحملات</Link></div></div><DashboardFeatureArt kind="overview" />
    </section>
    <div className="overviewStats">
      <article className="panel"><span>حالة Meta</span><strong className={connected ? 'statConnected' : ''}>{connected ? 'متصل' : 'غير متصل'}</strong></article>
      <article className="panel"><span>الحملات المحفوظة</span><strong>{campaignCount || 0}</strong></article>
      <article className="panel"><span>الحسابات المرتبطة</span><strong>{connections.length}</strong></article>
    </div>
    <div className="sectionHeading"><h2>مساحة العمل</h2><p>كل قسم يفتح في صفحة مستقلة.</p></div>
    <div className="dashboardRouteGrid">{cards.map(card => <DashboardFeatureCard key={card.href} href={card.href} kind={card.kind} title={card.title} desc={card.desc} />)}</div>
  </DashboardShell>;
}
