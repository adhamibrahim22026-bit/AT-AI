import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import DashboardShell from '@/components/dashboard-shell';
import AICopilot from '@/components/ai-copilot';
export default async function AssistantPage() {
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect('/login');
 return <DashboardShell active="assistant" title="مساعد At AI" subtitle="مساعدك الذكي لتحليل الحملات واقتراح فرص التحسين." email={user.email}>
 <section className="assistantHero"><span>✦</span><div><h2>ماذا تريد أن تحلل اليوم؟</h2><p>اكتب سؤالك وسيحلل المساعد البيانات المتاحة لحساب Meta المرتبط.</p></div></section>
 <section className="panel assistantPagePanel"><div className="panelTitle"><h3>المساعد التسويقي</h3><span className="pill neutral">AI Copilot</span></div><AICopilot/></section>
 </DashboardShell>;
}