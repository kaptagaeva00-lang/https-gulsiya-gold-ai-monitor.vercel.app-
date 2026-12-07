"use client";
import {useEffect,useState} from "react";
const TFS=["M1","M2","M3","M5","M15","M30","H1","H4","D1","W1","MN1"];
export default function Home(){
 const [data,setData]=useState(null),[error,setError]=useState("");
 useEffect(()=>{let alive=true;const load=async()=>{try{const r=await fetch("/api/monitor",{cache:"no-store"});const j=await r.json();if(alive){setData(j);setError("")}}catch(e){if(alive)setError("Не удалось получить состояние сервера")}};load();const id=setInterval(load,5000);return()=>{alive=false;clearInterval(id)}},[]);
 const reports=data?.reports||{};
 const fmt=v=>v===null||v===undefined?"—":v;
 return <main>
  <header><span className="status">READ-ONLY · NO AUTO-TRADING</span><h1>Gulsiya Gold AI Monitor</h1><p className="muted">XAUUSD / XAGUSD · Exness MT5 · Asia/Bishkek</p></header>
  <section className="panel"><h2>Подключение MT5</h2><div className="grid"><Metric label="Последний пакет" value={data?.lastReceived?new Date(data.lastReceived).toLocaleString("ru-RU"):"Ожидание"}/><Metric label="Получено пакетов" value={fmt(data?.packetCount)}/><Metric label="Таймфреймов" value={(data?.timeframes||[]).length+"/11"}/><Metric label="Хранилище" value={data?.persistence==="vercel_blob"?"Vercel Blob":"Память процесса"}/></div>{error&&<p className="warn">{error}</p>}<p className="muted small">Обновление панели каждые 5 секунд. Данные обновляются только при работающем MT5 и включённом советнике.</p></section>
  <section className="panel"><h2>Состояние рынка</h2><div className="tfgrid">{TFS.map(tf=>{const r=reports[tf];return <article className="tf" key={tf}><div className="tfhead"><b>{tf}</b><span className={r?"live":"offline"}>{r?"DATA":"WAIT"}</span></div>{r?<><strong className="price">{fmt(r.price)}</strong><p>{r.regime||r.status}</p><p className="muted small">Тренд: {r.trend}</p><p className="muted small">ATR: {fmt(r.volatility?.atr)} · ADX: {fmt(r.volatility?.adx)}</p><p className="muted small">SMT: {r.smt?.label||"—"}</p><p className="muted small">Stoch: {r.stochastic?.k}/{r.stochastic?.d}</p></>:<p className="muted small">Ожидаем закрытые свечи MT5</p>}</article>})}</div></section>
  <section className="panel"><h2>Условия скальпинга и режим дня</h2>{reports.H1||reports.M30?<><p><b>Тип дня (по H1):</b> {(reports.H1||reports.M30).dayRegime||"Недостаточно истории"}</p><p><b>Диапазон последних 24 свечей H1:</b> {fmt((reports.H1||reports.M30).dayRange)} · расширение: {fmt((reports.H1||reports.M30).dayExpansion)}x</p><p><b>Текущий режим:</b> {(reports.H1||reports.M30).regime}</p><p><b>Условия:</b> {(reports.M5||reports.M15||reports.M30)?.scalping||"Ожидание данных M5/M15/M30"}</p><p className="muted small">Не торговать против подтверждённого импульса только из-за перекоса толпы. Сжатие не предсказывает направление пробоя.</p></>:<p className="muted">Нужны данные H1 / M30 / M5.</p>}</section>
  <section className="panel"><h2>Последние события</h2>{data?.events?.length?data.events.map((e,i)=><div className="event" key={e.key||i}><b>{e.timeframe} · {e.label||e.type}</b><span className="muted small">{e.price} · {new Date(e.at).toLocaleString("ru-RU")}</span></div>):<p className="muted">Пока нет подтверждённых событий.</p>}</section>
  <p className="muted small footer">Аналитическая система, не финансовая рекомендация и не автоматическая торговля. SMT, дивергенции и пробои — вероятностные признаки.</p>
 </main>
}
function Metric({label,value}){return <div className="metric"><span className="muted">{label}</span><b>{value}</b></div>}
