"use client";
import { useEffect, useMemo, useState } from "react";

const TFS = ["M1", "M2", "M3", "M5", "M15", "M30", "H1", "H4", "D1", "W1", "MN1"];
const money = (n) => Number.isFinite(n) ? n.toFixed(3) : "—";
const signed = (n) => Number.isFinite(n) ? (n > 0 ? "+" : "") + n.toFixed(3) : "—";
const timeLabel = (ms) => ms ? new Date(ms).toLocaleString("ru-RU", { timeZone: "Asia/Bishkek", hour12: false }) : "—";

export default function CandleComparison() {
  const [tf, setTf] = useState("M1");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/candles/compare?tf=" + tf, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "Не удалось загрузить свечи");
        if (alive) { setData(json); setError(""); }
      } catch (e) {
        if (alive) { setError(e.message || "Ошибка загрузки"); setData(null); }
      } finally { if (alive) setLoading(false); }
    };
    load();
    const id = setInterval(load, 15000);
    return () => { alive = false; clearInterval(id); };
  }, [tf]);

  const comparison = useMemo(() => {
    if (!data) return { rows: [], matched: 0, avg: null, max: null, same: null };
    const exness = new Map(data.exnessBars.map((b) => [b.time, b]));
    const rows = data.biquoteBars.map((b) => {
      const e = exness.get(b.time);
      const delta = e ? b.close - e.close : null;
      const sameDirection = e ? Math.sign(b.close - b.open) === Math.sign(e.close - e.open) : null;
      return { ...b, exness: e || null, delta, sameDirection };
    });
    const matched = rows.filter((r) => r.exness);
    const abs = matched.map((r) => Math.abs(r.delta));
    return {
      rows, matched: matched.length,
      avg: abs.length ? abs.reduce((a, b) => a + b, 0) / abs.length : null,
      max: abs.length ? Math.max(...abs) : null,
      same: matched.length ? matched.filter((r) => r.sameDirection).length / matched.length * 100 : null,
    };
  }, [data]);

  return <section className="panel candle-panel">
    <div className="candle-heading">
      <div><h2>Свечи Biquote · XAUUSD</h2><p className="muted small">До 300 свечей из Biquote API. Время свечей приводится к UTC для сопоставления с Exness MT5.</p></div>
      <span className={loading ? "offline" : "live"}>{loading ? "ОБНОВЛЕНИЕ…" : data ? "ДАННЫЕ ПОЛУЧЕНЫ" : "ОЖИДАНИЕ"}</span>
    </div>
    <div className="candle-tfs">{TFS.map((item) => <button key={item} onClick={() => setTf(item)} className={tf === item ? "tab active" : "tab"}>{item}</button>)}</div>
    {error && <div className="notice"><b>ДАННЫЕ НЕДОСТУПНЫ</b><p>{error}</p><p className="small">Exness MT5 и Telegram продолжают работать независимо от этого модуля.</p></div>}
    {data && <>
      <div className="grid candle-metrics">
        <div className="metric"><span className="muted">Свечей Biquote</span><b>{data.biquoteCount}</b></div>
        <div className="metric"><span className="muted">Свечей Exness</span><b>{data.exnessCount}</b></div>
        <div className="metric"><span className="muted">Совпало по времени</span><b>{comparison.matched}</b></div>
        <div className="metric"><span className="muted">Средняя разница Close</span><b>{comparison.avg === null ? "—" : "$" + money(comparison.avg)}</b></div>
        <div className="metric"><span className="muted">Макс. разница Close</span><b>{comparison.max === null ? "—" : "$" + money(comparison.max)}</b></div>
        <div className="metric"><span className="muted">Совпало направление</span><b>{comparison.same === null ? "—" : comparison.same.toFixed(1) + "%"}</b></div>
      </div>
      {!comparison.matched && <div className="fund-empty"><b>НЕТ СОВПАДАЮЩИХ ВРЕМЕННЫХ МЕТОК</b><span>Сравнение появится, когда Exness MT5 пришлёт историю выбранного таймфрейма. Проверьте также, совпадает ли время открытия свечей в обоих источниках.</span></div>}
      <div className="candle-table-wrap">
        <table className="candle-table">
          <thead><tr><th>Время Бишкека</th><th>Biquote O</th><th>H</th><th>L</th><th>C</th><th>Exness C</th><th>Δ Close</th><th>Направление</th></tr></thead>
          <tbody>{comparison.rows.slice().reverse().map((b) => <tr key={b.time}>
            <td>{timeLabel(b.time)}</td><td>{money(b.open)}</td><td>{money(b.high)}</td><td>{money(b.low)}</td><td>{money(b.close)}</td>
            <td>{b.exness ? money(b.exness.close) : "—"}</td>
            <td className={b.delta === null ? "" : b.delta > 0 ? "positive" : b.delta < 0 ? "negative" : ""}>{b.delta === null ? "—" : signed(b.delta)}</td>
            <td>{b.exness ? (b.sameDirection ? "Совпало" : "Различается") : "Нет пары"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="muted small">Получено: {timeLabel(Date.parse(data.fetchedAt))} · Biquote: UTC · Exness: время MT5 преобразовано в UTC. Сравниваются свечи с одинаковым временем открытия. Непарные свечи не включаются в статистику.</p>
    </>}
  </section>;
}
