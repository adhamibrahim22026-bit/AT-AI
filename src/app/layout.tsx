import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'At AI | إدارة التسويق الذكي', description: 'منصة عربية لإدارة وتحليل الحملات الإعلانية بالذكاء الاصطناعي' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="ar" dir="rtl"><body>{children}</body></html>; }
