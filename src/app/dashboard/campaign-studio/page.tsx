import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import CampaignStudioForm from '@/components/campaign-studio-form';

export default async function CampaignStudioPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  return <main className="dash">
    <aside className="sidebar"><Link className="brand" href="/">AT<span>AI</span></Link><div className="sideLabel">مساحة العمل</div><Link className="sideLink" href="/dashboard">← العودة إلى لوحة التحكم</Link><Link className="sideActive" href="/dashboard/campaign-studio">✦ استوديو الحملات</Link><div className="sideBottom">Meta Ads · AI Studio</div></aside>
    <section className="dashMain">
      <header className="dashTop"><div><div className="muted">مساحة العمل / استوديو الحملات</div><h1>استوديو إنشاء الحملات</h1><p className="muted">حوّل وصف منتجك إلى خطة إعلانية متكاملة.</p></div><Link className="navbtn" href="/dashboard">لوحة التحكم</Link></header>
      <CampaignStudioForm />
    </section>
  </main>;
}
