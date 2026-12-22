import Link from 'next/link';
import type { ReactNode } from 'react';

const items = [
  ['▦', 'نظرة عامة', '/dashboard', 'overview'],
  ['▤', 'الحملات', '/dashboard/campaigns', 'campaigns'],
  ['◎', 'الحسابات المتصلة', '/dashboard/accounts', 'accounts'],
  ['▥', 'التحليلات', '/dashboard/analytics', 'analytics'],
  ['✦', 'مساعد At AI', '/dashboard/assistant', 'assistant'],
  ['✧', 'استوديو الحملات', '/dashboard/campaign-studio', 'studio'],
] as const;

export default function DashboardShell({ active, title, subtitle, email, children }: {
  active: string; title: string; subtitle: string; email?: string; children: ReactNode;
}) {
  return <main className="dash">
    <aside className="sidebar" aria-label="التنقل الرئيسي">
      <Link className="brand" href="/" prefetch>AT<span>AI</span></Link>
      <div className="sideLabel">مساحة العمل</div>
      {items.map(([icon, label, href, key]) => <Link key={key} prefetch className={active === key ? 'sideActive' : 'sideLink'} aria-current={active === key ? 'page' : undefined} href={href}><span>{icon}</span>{label}</Link>)}
      <div className="sideBottom">الإصدار الأول · Meta Ads</div>
    </aside>
    <section className="dashMain">
      <header className="dashTop">
        <div><div className="muted">مساحة العمل / {title}</div><h1>{title}</h1><p className="muted">{subtitle}</p></div>
        <div className="dashHeaderActions"><span className="dashUser">{email || ''}</span><form action="/api/auth/signout" method="post"><button className="navbtn" type="submit">تسجيل الخروج</button></form></div>
      </header>
      {children}
      <footer>At AI · {email || 'مساحة عملك الذكية'}</footer>
    </section>
  </main>;
}
