"use client";
import {useEffect,useState} from "react";
const fmt=(v,d=2)=>v===null||v===undefined||v===""?"—":Number.isFinite(Number(v))?Number(v).toFixed(d):"—";
export default function SessionIntelligence(){
 const [data,setData]=useState(null),[error,setError]=useState("");
 useEffect(()=>{let alive=true;const load=async()=>{try{const r=await fetch("/api/session-outlook",{cache:"no-store"});if(!r.ok)throw new Error("HTTP "+r.status);const j=await r.json();if(alive){setData(j);setError("");}}catch(e){if(alive)setError(e.message||"Не удалось загрузить обзор");}};load();const id=setInterval(load,30000);return()=>{alive=false;clearInterval(id)}},[]);
 const m=data?.market;
 return <section className="panel session-panel">
 <div className="session-heading"><div><span className="status">GULSIYA AI · SESSION INTELLIGENCE</span><h2>Обзор перед торговыми сессиями</h2><p className="muted small">Время публикаций учитывает летнее и зимнее время финансового центра. Все часы — Бишкек (UTC+6).</p></div><span className="muted small">{data?.updatedAt?new Date(data.updatedAt).toLocaleTimeString("ru-RU",{timeZone:"Asia/Bishkek"})+" · Бишкек":"Ожидание данных"}</span></div>
 {error&&<p className="warn">{error}</p>}
 <div className="session-grid">{(data?.sessions||[]).map(s=><article className="session-card" key={s.id}><div className="session-card-top"><b>{s.name}</b><span className="session-tag">−30 мин до открытия</span></div><strong>{s.reportTimeBishkek}</strong><span className="muted small">Публикация · Бишкек</span><p className="muted small">Открытие: {s.opensAtLocal} · {s.timezone}</p></article>)}</div>
 <h3>Текущее заключение GULSIYA AI</h3>
 {!m?.valid?<div className="notice"><b>НЕДОСТАТОЧНО СВЕЖИХ ДАННЫХ</b><p>Для заключения нужны актуальные закрытые свечи H1 и M15 из MT5. Направление и уровни не подменяются предположениями.</p></div>:<>
 <div className="session-metrics"><div className="metric"><span className="muted">XAUUSD · MT5</span><b>{fmt(m.price)}</b></div><div className="metric"><span className="muted">Режим</span><b>{m.regime}</b></div><div className="metric"><span className="muted">Итоговый уклон</span><b>{m.bias}</b></div></div>
 <div className="reportgrid"><article className="report"><b>Структура по ТФ</b><span>H4: {m.trends.H4}</span><span>H1: {m.trends.H1}</span><span>M15: {m.trends.M15}</span><span>Волатильность H1: {m.volatility}</span></article><article className="report"><b>Ключевые уровни</b><span>Поддержка: {fmt(m.levels.support)}</span><span>Сопротивление: {fmt(m.levels.resistance)}</span><span className="muted small">Расчётные swing-уровни MT5, не реальные заявки или стопы.</span></article><article className="report"><b>Амплитуда отдельно от направления</b><span>ATR H1: {'$'}{fmt(m.atrH1)}</span><span>12 часов: ориентир ±{'$'}{fmt(m.range12)}</span><span>24 часа: ориентир ±{'$'}{fmt(m.range24)}</span><span className="muted small">Приближение ATR(H1) × √N; не ценовая цель и не гарантия.</span></article></div>
 <div className="reportgrid session-scenarios"><article className="report"><b>Бычий сценарий</b><span>{m.bull}</span></article><article className="report"><b>Медвежий сценарий</b><span>{m.bear}</span></article></div>
 </>}
 <div className="notice session-macro"><b>Фундаментальные события</b><p>{m?.macro||"Макрокалендарь не подключён. Непроверенные новости и время публикаций не показываются."}</p><p>Расписание следует сверять по Investing.com и TradingView Economic Calendar, затем переводить в Бишкек.</p></div>
 <p className="muted small">Источники котировок: {m?.source||"Exness MT5; данные появятся после получения свежего пакета."} · Время обновления свечей: {m?.updatedAt?new Date(m.updatedAt).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}):"—"} Бишкек.</p>
 <p className="muted small">Сценарии — условия наблюдения, не команда BUY/SELL. Не входить в середине диапазона, на неподтверждённом пробое, перед важными новостями или при расширенном спреде.</p>
 </section>;
}
