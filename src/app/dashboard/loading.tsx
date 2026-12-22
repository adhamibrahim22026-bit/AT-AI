export default function DashboardLoading() {
  return (
    <main dir="rtl" aria-label="جارٍ تحميل الصفحة" style={{ minHeight: '100vh', display: 'flex', background: '#080a17', color: '#edf2ff', fontFamily: 'Arial,Tahoma,sans-serif' }}>
      <aside style={{ width: 230, padding: 24, borderLeft: '1px solid #252b45', background: '#101426' }}>
        <div style={{ width: 110, height: 24, borderRadius: 8, background: '#26314a', marginBottom: 42 }} />
        {[1,2,3,4,5,6].map((n) => <div key={n} style={{ height: 42, marginBottom: 12, borderRadius: 9, background: '#1b2239' }} />)}
      </aside>
      <section style={{ flex: 1, minWidth: 0, padding: '32px clamp(16px,3vw,42px)' }}>
        <div style={{ height: 14, width: 120, borderRadius: 8, background: '#28314a', marginBottom: 14 }} />
        <div style={{ height: 30, width: 220, borderRadius: 8, background: '#303a55', marginBottom: 32 }} />
        <div style={{ height: 150, borderRadius: 16, background: 'linear-gradient(110deg,#142b36,#191a35)', border: '1px solid #35435e', marginBottom: 18 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 14 }}>
          {[1,2,3,4].map((n) => <div key={n} style={{ height: 112, borderRadius: 14, background: '#151a30', border: '1px solid #303953' }} />)}
        </div>
        <p style={{ color: '#8e9bb9', fontSize: 12, marginTop: 24 }}>AT AI · جارٍ تجهيز الصفحة…</p>
      </section>
    </main>
  );
}
