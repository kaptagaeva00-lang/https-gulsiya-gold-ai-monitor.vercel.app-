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
import {useEffect,useMemo,useState} from "react";
const TFS=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
function pct(n){return Math.max(0,Math.min(100,Number(n)||0));}
function Meter({buy=50,sell=50}){return <div className="meter"><div className="buy" style={{width:pct(buy)+"%"}}/><div className="sell" style={{width:pct(sell)+"%"}}/></div>}
function Card({title,children}){return <section className="panel"><h2>{title}</h2>{children}</section>}
export default function Home(){
 const [data,setData]=useState(null),[error,setError]=useState("");
 useEffect(()=>{let live=true;const load=async()=>{try{const r=await fetch("/api/monitor",{cache:"no-store"});if(!r.ok)throw new Error("HTTP "+r.status);const j=await r.json();if(live){setData(j);setError("");}}catch(e){if(live)setError(e.message)}};load();const id=setInterval(load,5000);return()=>{live=false;clearInterval(id)}},[]);
 const reports=data?.reports||{};
 const ready=TFS.filter(tf=>reports[tf]?.status==="ok");
 const total=ready.length?Math.round(ready.reduce((n,tf)=>n+reports[tf].probability.buy,0)/ready.length):50;
 const fundamental={status:"not_connected",message:"Экономический календарь и геополитические новости требуют проверенного внешнего источника. Не подставляем выдуманные новости."};
 return <main>
  <header className="top"><div><span className="status">READ-ONLY · EXNESS MT5</span><h1>GULSIYA GOLD AI</h1><p className="muted">Единая аналитическая панель XAUUSD / XAGUSD</p></div><div className="live">{data?.ok?"● FEED ONLINE":"○ WAITING FEED"}</div></header>
  <div className="grid summary">
   <div className="metric"><span className="muted">Получено пакетов</span><b>{data?.packetCount??"—"}</b></div>
   <div className="metric"><span className="muted">Таймфреймы с данными</span><b>{ready.length}/11</b></div>
   <div className="metric"><span className="muted">BUY · средний score</span><b className="green">{ready.length?total+"%":"—"}</b></div>
   <div className="metric"><span className="muted">SELL · средний score</span><b className="red">{ready.length?100-total+"%":"—"}</b></div>
  </div>
  <Card title="Вероятностный уклон по таймфреймам">
   <p className="muted small">Это эвристический score технических факторов, а не статистически доказанная вероятность исхода сделки.</p>
   <div className="tfgrid">{TFS.map(tf=>{const r=reports[tf];return <div className="tfcard" key={tf}><div className="tfhead"><b>{tf}</b><span>{r?.status==="ok"?r.marketMode:"Нет данных"}</span></div><Meter buy={r?.probability?.buy??50} sell={r?.probability?.sell??50}/><div className="split"><strong className="green">BUY {r?.probability?.buy??"—"}%</strong><strong className="red">SELL {r?.probability?.sell??"—"}%</strong></div><p className="small muted">{r?.structure||"Ожидание истории"}</p></div>})}</div>
  </Card>
  <Card title="Мультитаймфреймная техническая картина">
   <div className="reportgrid">{TFS.filter(tf=>reports[tf]?.status==="ok").map(tf=>{const r=reports[tf];return <div className="report" key={tf}><b>{tf}</b><span>{r.price}</span><span>Структура: {r.trend}</span><span>Состояние: {r.structure}</span><span>ATR: {r.atr} · волатильность: {r.volatility}</span><span>Stochastic: {r.stochastic?.k??"—"}/{r.stochastic?.d??"—"} · дивергенция: {r.stochasticDivergence}</span><span>EMA20/50: {r.ema20??"—"} / {r.ema50??"—"}</span><span>SMT: {r.smt}</span><span>Ликвидность выше: {r.levels?.above?.join(", ")||"—"}</span><span>Ликвидность ниже: {r.levels?.below?.join(", ")||"—"}</span></div>})}</div>
   {!ready.length&&<p className="muted">Ожидаем минимум 30 закрытых свечей по каждому таймфрейму.</p>}
  </Card>
  <Card title="Фундаментальный анализ">
   <div className="notice"><b>Модуль источников не подключён</b><p>{fundamental.message}</p><p>После подключения календаря здесь будут ближайшие события, прогноз, факт, отклонение, влияние на USD/доходности и сценарий для золота. Отдельно — геополитические риски и итоги FOMC, NFP, CPI.</p></div>
  </Card>
  <Card title="Ликвидность и внешние индикаторы">
   <div className="reportgrid"><div className="report"><b>Crowd Stop Loss</b><span>Ожидание прямого источника TLAP. Swing-уровни выше/ниже цены — только прокси, не реальные стопы толпы.</span></div><div className="report"><b>MAGMA</b><span>Ожидание подтверждённого потока TLAP. Не имитируем стакан OANDA данными Exness.</span></div><div className="report"><b>SMT</b><span>Сравнение XAUUSD и XAGUSD будет корректно только при совпадающих временных барах и истории обоих символов.</span></div></div>
  </Card>
  <Card title="Telegram уведомления">
   <p>Серверная отправка уже подготовлена через TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID. События: BOS/CHoCH после закрытия свечи, смена режима волатильности, расхождение SMT, касание ключевого уровня и существенный сдвиг BUY/SELL score.</p>
   <p className="muted small">Чтобы уведомления заработали, нужно задать токен и chat ID в Production Variables Vercel. Не публикуйте токен в чате.</p>
  </Card>
  <footer className="muted small">Последний пакет: {data?.lastReceived?new Date(data.lastReceived).toLocaleString("ru-RU"):"нет данных"} · автообновление страницы каждые 5 секунд · {error?"Ошибка: "+error:""}</footer>
 </main>
}
