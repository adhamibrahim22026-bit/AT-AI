import Link from 'next/link';
import { signIn, signUp } from './actions';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const params = await searchParams;
  return (
    <main className="authPremium">
      <div className="authAmbient authAmbientOne" />
      <div className="authAmbient authAmbientTwo" />
      <header className="authHeader">
        <Link className="authBrand" href="/">
          <span className="authBrandMark">AT<span>AI</span></span>
          <span className="authBrandText">AT AI<small>INTELLIGENCE WORKSPACE</small></span>
        </Link>
        <Link className="authBack" href="/">العودة إلى الرئيسية <span>←</span></Link>
      </header>
      <div className="authLayout">
        <section className="authStory">
          <div className="authStoryBadge"><i /> منصة الذكاء الاصطناعي للتسويق</div>
          <h1>كل أدواتك الذكية،<br /><span>في مساحة واحدة.</span></h1>
          <p>أدر حملاتك، اربط حساباتك، وافهم أداءك التسويقي من لوحة تحكم واحدة مصممة لتمنحك رؤية أوضح وقرارات أذكى.</p>
          <div className="authVisual" aria-hidden="true">
            <div className="authVisualGrid" />
            <div className="authVisualOrbit authVisualOrbitA" />
            <div className="authVisualOrbit authVisualOrbitB" />
            <div className="authVisualCore"><b>AT</b><strong>AI</strong><small>SMART ENGINE</small></div>
            <div className="authFloat authFloatTop"><span>✦</span><div><b>AI COPILOT</b><small>مساعدك التسويقي</small></div><i /></div>
            <div className="authFloat authFloatBottom"><span>↗</span><div><b>CAMPAIGN INSIGHTS</b><small>تحليلات وأداء الحملات</small></div></div>
          </div>
          <div className="authStoryFoot"><span>ذكاء اصطناعي</span><i /><span>تحليلات مباشرة</span><i /><span>إدارة موحّدة</span></div>
        </section>
        <section className="authPanel">
          <div className="authPanelHead"><span className="authKicker">مرحباً بعودتك</span><h2>ابدأ من هنا</h2><p>سجّل الدخول إلى مساحة عملك أو أنشئ حساباً جديداً.</p></div>
          {params.error && <div className="authAlert">تعذرت العملية. تحقق من البريد وكلمة المرور ثم حاول مجدداً.</div>}
          {params.message && <div className="authAlert">{params.message}</div>}
          <div className="authFormBlock">
            <h3>تسجيل الدخول</h3>
            <form action={signIn} className="authForm">
              <label>البريد الإلكتروني<input name="email" type="email" required autoComplete="email" placeholder="name@example.com" /></label>
              <label>كلمة المرور<input name="password" type="password" required minLength={8} autoComplete="current-password" placeholder="أدخل كلمة المرور" /></label>
              <button className="authSubmit" type="submit">تسجيل الدخول <span>←</span></button>
            </form>
          </div>
          <div className="authSeparator"><span>أو أنشئ حساباً جديداً</span></div>
          <details className="authSignup">
            <summary>ليس لديك حساب؟ <b>إنشاء حساب جديد</b></summary>
            <form action={signUp} className="authForm authSignupForm">
              <label>الاسم<input name="fullName" required placeholder="اسمك الكامل" /></label>
              <label>البريد الإلكتروني<input name="email" type="email" required placeholder="name@example.com" /></label>
              <label>كلمة المرور<input name="password" type="password" required minLength={8} placeholder="8 أحرف على الأقل" /></label>
              <button className="authSubmit authSubmitSecondary" type="submit">إنشاء حساب <span>←</span></button>
            </form>
          </details>
          <div className="authSecure"><span>⌑</span> بياناتك محمية وتُدار عبر اتصال آمن.</div>
          <small className="authFinePrint">إذا كان تأكيد البريد مفعّلاً في Supabase، ستحتاج إلى تأكيده قبل أول دخول.</small>
        </section>
      </div>
      <footer className="authFooter">© AT AI · مساحة عملك الذكية</footer>
    </main>
  );
}
