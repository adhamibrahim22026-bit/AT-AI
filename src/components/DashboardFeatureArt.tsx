import Link from 'next/link';
import styles from './DashboardFeatureArt.module.css';

export type DashboardFeatureKind = 'campaigns' | 'accounts' | 'analytics' | 'assistant' | 'studio' | 'overview';
const labels: Record<DashboardFeatureKind, string> = { campaigns: 'لوحة الحملات', accounts: 'شبكة الحسابات المتصلة', analytics: 'مخطط التحليلات', assistant: 'نواة الذكاء الاصطناعي', studio: 'استوديو الإبداع', overview: 'مركز التحكم الذكي AT AI' };

export function DashboardFeatureArt({ kind }: { kind: DashboardFeatureKind }) {
  return <div className={styles.art + ' ' + styles[kind]} role="img" aria-label={labels[kind]}>
    <div className={styles.glow} />
    {kind === 'campaigns' && <div className={styles.window}><header><i/><i/><i/><span>CAMPAIGN PERFORMANCE</span></header><div className={styles.metric}><small>REACH</small><b>128.6K</b><em>↗ 18.4%</em></div><div className={styles.bars}>{[34,54,43,72,58,91,68,100,78].map((n,i)=><i key={i} style={{height:n+'%',animationDelay:(i*90)+'ms'}}/>)}</div><footer>● ACTIVE CAMPAIGN <b>LIVE</b></footer></div>}
    {kind === 'accounts' && <div className={styles.network}><div className={styles.core}>AT<small>CONNECTED</small></div><div className={styles.node + ' ' + styles.top}>f<small>FACEBOOK</small></div><div className={styles.node + ' ' + styles.left}>◎<small>INSTAGRAM</small></div><div className={styles.node + ' ' + styles.right}>◉<small>ADS</small></div><i className={styles.pulse}/></div>}
    {kind === 'analytics' && <div className={styles.analytics}><header><span>PERFORMANCE</span><b>+24.8%</b></header><strong>84,290 <small>REACH</small></strong><div className={styles.graph}>{[28,45,36,59,47,73,61,88,70,100].map((n,i)=><i key={i} style={{height:n+'%',animationDelay:(i*75)+'ms'}}/>)}<svg viewBox="0 0 320 100" preserveAspectRatio="none"><path d="M0 78 C28 68 34 76 58 58 S93 68 116 43 S152 56 178 31 S211 48 238 25 S279 35 320 5"/></svg></div><footer>MON　 WED　 FRI　 SUN</footer></div>}
    {kind === 'assistant' && <div className={styles.ai}><div className={styles.orbit}/><div className={styles.orbit2}/><div className={styles.orbit3}/><div className={styles.aiCore}>✦<small>AT INTELLIGENCE</small></div><i/><b>THINK　•　ANALYZE　•　CREATE</b></div>}
    {kind === 'studio' && <div className={styles.studio}><div className={styles.poster}><header>CREATIVE STUDIO <b>✦</b></header><strong>MAKE<br/>IT<br/><em>MATTER.</em></strong><small>CAMPAIGN / 2026</small></div><div className={styles.palette}><i/><i/><i/><i/></div><span>↖</span></div>}
    {kind === 'overview' && <div className={styles.overview}><div className={styles.ring}/><div className={styles.ring2}/><div className={styles.overviewCore}>AT<b>AI</b></div><div className={styles.live}> <small>LIVE SYSTEM</small><b>● ONLINE</b></div><div className={styles.growth}><small>SMART GROWTH</small><b>+32.8%</b></div><i>✦</i></div>}
  </div>;
}

export function DashboardFeatureCard({ href, kind, title, desc }: { href: string; kind: Exclude<DashboardFeatureKind, 'overview'>; title: string; desc: string }) {
  return <Link className={styles.card} href={href} prefetch><DashboardFeatureArt kind={kind}/><div className={styles.copy}><h3>{title}</h3><p>{desc}</p></div><span className={styles.arrow}>←</span></Link>;
}
