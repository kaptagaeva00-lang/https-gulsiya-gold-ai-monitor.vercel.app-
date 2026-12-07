export const dynamic = "force-dynamic";
async function getStatus() {
  try { const r = await fetch(new URL("/api/monitor", process.env.NEXT_PUBLIC_SITE_URL || "https://gulsiya-gold-ai-monitor-gulsiya.vercel.app"), { cache: "no-store" }); return await r.json(); }
  catch { return { ok: false }; }
}
export default async function Home() {
  const data = await getStatus();
  return <main>
    <span className="status">READ-ONLY · NO TRADING</span>
    <h1>Gulsiya Gold Monitor</h1>
    <p className="muted">Мониторинг XAUUSD / XAGUSD · Exness MT5 → Vercel → Telegram</p>
    <section className="panel">
      <h2>Состояние приёмника MT5</h2>
      <div className="grid">
        <div className="metric"><span className="muted">Последний пакет</span><b>{data.lastReceived ? new Date(data.lastReceived).toLocaleString("ru-RU") : "Ожидание данных"}</b></div>
        <div className="metric"><span className="muted">Таймфреймы</span><b>{data.timeframes?.length || 0}</b></div>
        <div className="metric"><span className="muted">Всего пакетов</span><b>{data.packetCount || 0}</b></div>
      </div>
      <p className="muted">API: <code>/api/mt5-feed</code> · Статус: {data.ok ? "работает" : "нет данных в текущем экземпляре"}</p>
    </section>
    <section className="panel"><h2>Аналитические модули</h2><p>Структура рынка · BOS/CHoCH · диапазон/импульс · ATR · Stochastic · SMT XAU/XAG · уровни ликвидности.</p><p className="muted">Сигналы формируются только по закрытым свечам. Это аналитика, не торговый робот.</p></section>
  </main>;
}