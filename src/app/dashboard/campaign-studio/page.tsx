import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import DashboardShell from '@/components/dashboard-shell';
import CampaignStudioForm from '@/components/campaign-studio-form';

export default async function CampaignStudioPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  return <DashboardShell active="studio" title="استوديو الحملات" subtitle="حوّل وصف منتجك إلى خطة إعلانية متكاملة." email={user.email}>
    <CampaignStudioForm />
  </DashboardShell>;
}
