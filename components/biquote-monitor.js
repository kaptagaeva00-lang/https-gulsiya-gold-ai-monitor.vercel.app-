"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const TFS = ["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const TABS = [
  ["overview","Обзор"],["mode","Режим рынка"],["stochastic","Stochastic 5,3,3"],
  ["structure","Структура"],["levels","Уровни"],["crowd","Скопление ликвидности"],
  ["fundamental","Фундаментальный анализ"],["candles","Свечи Biquote"],["ai","Biquote AI Monitor"],["events","События"],
];
const fmt = (v, digits=2) => v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? "—" : Number(v).toLocaleString("en-US",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const dateTime = (v) => v ? new Date(v).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}) : "—";
const last = (a) => Array.isArray(a) && a.length ? a[a.length-1] : null;
function Panel({title,children}) { return <section className="panel"><h2>{title}</h2>{children}</section>; }
function Metric({label,value}) { return <div className="metric"><span className="muted">{label}</span><b>{value}</b></div>; }

function CandleChart({bars=[]}) {
  const data = bars.slice(-70);
  if (!data.length) return <div className="fund-empty">Нет свечей для графика</div>;
  const min = Math.min(...data.map(x=>x.low)), max = Math.max(...data.map(x=>x.high));
  const range = Math.max(max-min,0.00001), w=900, h=260, step=w/data.length;
  return <div className="chart-wrap"><svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="График закрытых свечей XAUUSD">
    {[0,1,2,3,4].map(i=><line key={i} x1="0" x2={w} y1={i*h/4} y2={i*h/4} stroke="currentColor" opacity=".12"/>)}
    {data.map((c,i)=>{const x=i*step+step/2, y=v=>h-((v-min)/range)*(h-18)-9, up=c.close>=c.open, color=up?"#16a36a":"#dc5252", top=Math.min(y(c.open),y(c.close)), body=Math.max(2,Math.abs(y(c.open)-y(c.close)));return <g key={c.time}><line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth="1.4"/><rect x={x-step*.28} y={top} width={Math.max(2,step*.56)} height={body} fill={color} rx="1"/></g>;})}
  </svg><div className="chart-axis"><span>{dateTime(data[0].time)}</span><span>{dateTime(last(data).time)}</span></div></div>;
}
function TfCard({tf,r,onClick,active}) {
  const ready=r?.status==="ok";
  const partial=!ready && Boolean(r?.candles?.length);
  return <button type="button" className={`tfcard tfbutton ${active?"selected":""}`} onClick={onClick}>
    <div className="tfhead"><b>{tf}</b><span className={ready?"live":partial?"partial":"offline"}>{ready?"BIQUOTE":partial?"PARTIAL":"WAIT"}</span></div>
    {ready||partial?<><strong className="price">{fmt(r.price,3)}</strong><p className="small muted">{ready?r.marketMode:"Недостаточно истории для полного расчёта"}</p>{ready&&<><div className="split"><b className="green">BUY {r.probability?.buy ?? "—"}%</b><b className="red">SELL {r.probability?.sell ?? "—"}%</b></div><p className="small muted">ADX {fmt(r.adx?.value,1)} · ATR {fmt(r.atr,3)}</p></>}<p className="small muted">{r.goldBars||r.candles.length} закрытых свечей</p></>:<p className="small muted">{r?.error || "Ожидание данных Biquote"}</p>}
  </button>;
}
function EventCard({item}) {
  const title=item.title||item.name||item.event||item.indicator||"Экономическое событие";
  const when=item.date||item.time||item.timestamp||item.publishedAt;
  return <article className="fund-card"><div className="fund-card-top"><b>{title}</b><span className="fund-tag">{item.importance||item.impact||"NEWS"}</span></div><p>{item.summary||item.description||item.country||item.currency||""}</p><div className="fund-meta">{dateTime(when)} · {item.source||"Biquote"}</div><div className="fund-card-bottom"><span>Actual: <b>{item.actual??"—"}</b></span><span>Forecast: <b>{item.forecast??"—"}</b></span><span>Previous: <b>{item.previous??"—"}</b></span></div></article>;
}

export default function BiquoteMonitor() {
  const [data,setData]=useState(null),[error,setError]=useState(""),[tab,setTab]=useState("overview");
  const [tf,setTf]=useState("M5"),[loading,setLoading]=useState(true),[updated,setUpdated]=useState(null);
  const load=useCallback(async()=>{
    try {
      const response=await fetch("/api/biquote-monitor",{cache:"no-store"});
      const json=await response.json();
      if(!response.ok) throw new Error(json.error||"Ошибка API Biquote");
      setData(json); setError(json.ok?"":(json.errors||[]).join(" · ")||"Biquote пока не вернул достаточно закрытых свечей");
      setUpdated(new Date());
    } catch(e) { setError(e.message||"Не удалось получить данные Biquote"); }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{load();const id=setInterval(load,10000);return()=>clearInterval(id);},[load]);
  const report=data?.reports?.[tf];
  const readyCount=data?.readyTimeframes?.length||0;
  const price=data?.price??report?.price;
  const marketDirection=useMemo(()=>{const vals=TFS.map(x=>data?.reports?.[x]).filter(x=>x?.status==="ok");if(!vals.length)return "Нет данных";const buy=vals.reduce((s,x)=>s+(x.probability?.buy??50),0)/vals.length;return buy>=58?"Преимущество BUY":buy<=42?"Преимущество SELL":"Смешанная картина";},[data]);
  return <main>
    <header className="top"><div><span className="status">READ-ONLY · BIQUOTE LIVE API</span><h1>GULSIYA BIQUOTE AI MONITOR</h1><p className="muted">Отдельный монитор XAUUSD · Источник: Biquote · Бишкек UTC+6 · без автоторговли</p></div><div className={data?.quoteFresh?"live":"offline"}>{data?.quoteFresh?"● LIVE FEED":"○ WAITING FEED"}</div></header>
    <div className="grid summary">
      <Metric label="XAUUSD" value={price?fmt(price,3):"—"}/>
      <Metric label="Таймфреймы" value={`${readyCount}/11`}/>
      <Metric label="Biquote quote age" value={data?.quoteAgeSeconds!=null?`${data.quoteAgeSeconds}s`:"—"}/>
      <Metric label="Рынок" value={data?.marketState||"—"}/>
    </div>
    <nav className="tabs">{TABS.map(([id,label])=><button type="button" key={id} className={`tab ${tab===id?"active":""}`} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {error&&<div className="fund-empty"><b>ЧАСТИЧНЫЕ ДАННЫЕ</b><span>{error}</span></div>}
    {tab==="overview"&&<><Panel title="График XAUUSD · Biquote"><div className="tf-picker">{TFS.map(x=><button key={x} className={tf===x?"active":""} onClick={()=>setTf(x)}>{x}</button>)}</div><div className="chart-price"><b>{tf}</b><strong>{fmt(report?.price??price,3)}</strong><span className="muted small">Последняя закрытая свеча · {dateTime(report?.barTime)}</span></div><CandleChart bars={report?.candles||[]}/></Panel><Panel title="Мультитаймфреймная картина"><div className="tfgrid">{TFS.map(x=><TfCard key={x} tf={x} r={data?.reports?.[x]} active={tf===x} onClick={()=>setTf(x)}/>)}</div></Panel><Panel title="Общий контекст"><div className="grid summary"><Metric label="Мультитаймфрейм" value={marketDirection}/><Metric label="Последнее обновление" value={dateTime(updated)}/><Metric label="Источник" value="BIQUOTE API"/></div></Panel></>}
    {tab==="mode"&&<Panel title="Режим рынка"><div className="tf-picker">{TFS.map(x=><button key={x} className={tf===x?"active":""} onClick={()=>setTf(x)}>{x}</button>)}</div>{report?.status==="ok"?<div className="grid summary"><Metric label="Режим" value={report.marketMode}/><Metric label="Тренд" value={report.trend}/><Metric label="ADX" value={fmt(report.adx?.value,1)}/><Metric label="Сила тренда" value={report.trendStrength}/><Metric label="Волатильность" value={report.volatility}/><Metric label="Изменение волатильности" value={report.volatilityChange}/><Metric label="ATR(14)" value={fmt(report.atr,3)}/><Metric label="План наблюдения" value={report.scalpGuidance?.action||"Ожидание подтверждения"}/></div>:<p className="muted">Нет достаточной истории для {tf}</p>}</Panel>}
    {tab==="stochastic"&&<Panel title="Stochastic 5,3,3"><div className="tf-picker">{TFS.map(x=><button key={x} className={tf===x?"active":""} onClick={()=>setTf(x)}>{x}</button>)}</div><div className="grid summary"><Metric label="%K" value={fmt(report?.stochastic?.k,2)}/><Metric label="%D" value={fmt(report?.stochastic?.d,2)}/><Metric label="Дивергенция" value={report?.stochasticDivergence?.label||report?.stochasticDivergence||"Нет подтверждения"}/></div><p className="muted small">Расчёт по закрытым свечам Biquote. Неподтверждённые экстремумы не считаются сигналом.</p></Panel>}
    {tab==="structure"&&<Panel title="Структура рынка"><div className="tf-picker">{TFS.map(x=><button key={x} className={tf===x?"active":""} onClick={()=>setTf(x)}>{x}</button>)}</div><div className="grid summary"><Metric label="Направление" value={report?.trend||"—"}/><Metric label="Структура" value={report?.structure||"—"}/><Metric label="Ликвидность / sweep" value={report?.liquiditySweep?.label||"—"}/><Metric label="SMT XAU/XAG" value={report?.smt||"Недостаточно синхронных данных"}/></div><p className="muted small">SMT рассчитывается только при наличии синхронных свечей XAUUSD и XAGUSD. Отсутствие серебряных данных не блокирует золото.</p></Panel>}
    {tab==="levels"&&<Panel title="Уровни и реакция"><div className="tf-picker">{TFS.map(x=><button key={x} className={tf===x?"active":""} onClick={()=>setTf(x)}>{x}</button>)}</div><div className="tfgrid">{(report?.levelsEvents||[]).map((x,i)=><article className="tfcard" key={i}><b>{fmt(x.level,2)}</b><p>{x.event||x.type||"Уровень"}</p></article>)}</div><p className="muted small">Показываются только заданные уровни. Новые уровни автоматически не добавляются.</p></Panel>}
    {tab==="crowd"&&<Panel title="Скопление ликвидности"><div className="fund-empty"><b>DATA UNAVAILABLE</b><span>BIQUOTE передаёт котировки и OHLC-свечи, но не предоставляет карту брокерских стоп-лоссов, клиентских позиций или скопления отложенных ордеров. Панель оставлена отдельно; фиктивные зоны не рисуются.</span></div></Panel>}
    {tab==="candles"&&<Panel title="Свечи Biquote"><div className="tf-picker">{TFS.map(x=><button key={x} className={tf===x?"active":""} onClick={()=>setTf(x)}>{x}</button>)}</div><div className="chart-price"><b>{tf}</b><strong>{fmt(report?.price??price,3)}</strong><span className="muted small">Закрытые OHLC · {report?.goldBars||0} свечей</span></div><CandleChart bars={report?.candles||[]}/><div className="grid summary"><Metric label="Open" value={fmt(last(report?.candles)?.open,3)}/><Metric label="High" value={fmt(last(report?.candles)?.high,3)}/><Metric label="Low" value={fmt(last(report?.candles)?.low,3)}/><Metric label="Close" value={fmt(last(report?.candles)?.close,3)}/></div></Panel>}
    {tab==="ai"&&<Panel title="Biquote AI Monitor"><p className="muted">Технический обзор только по закрытым свечам BIQUOTE. Оценки BUY/SELL — расчётный технический уклон, не статистическая вероятность.</p><div className="tfgrid">{TFS.map(x=><TfCard key={x} tf={x} r={data?.reports?.[x]} active={tf===x} onClick={()=>setTf(x)}/>)}</div></Panel>}
    {tab==="fundamental"&&<><Panel title="Фундаментальный анализ XAUUSD"><p className="muted">Только фактические данные календаря и новостей Biquote. Время отображается по Бишкеку.</p>{data?.calendar?.ok?data.calendar.items.map((item,i)=><EventCard key={i} item={item}/>):<div className="fund-empty">Календарь Biquote временно недоступен: {data?.calendar?.error||"нет событий"}</div>}</Panel><Panel title="Новости рынка"><p className="muted">События новостного потока, без выдуманных прогнозов.</p>{data?.news?.ok&&data.news.items.length?data.news.items.map((item,i)=><EventCard key={i} item={item}/>):<div className="fund-empty">Новости Biquote пока недоступны.</div>}</Panel></>}
    {tab==="events"&&<Panel title="Последние события уровней">{data?.events?.length?data.events.map((item,i)=><EventCard key={i} item={item}/>):<div className="fund-empty">Нет подтверждённых событий по уровням.</div>}</Panel>}
    <footer className="muted small">Источник котировок: Biquote · обновление каждые 10 секунд · последний запрос: {dateTime(updated)} · {loading?"Загрузка…":"Автономный монитор · без подключения Exness MT5"}</footer>
  </main>;
}
