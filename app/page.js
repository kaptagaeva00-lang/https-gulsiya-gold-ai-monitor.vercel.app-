"use client";
import {useEffect,useState} from "react";

const TFS=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const TABS=[
 ["overview","Обзор"],["scalp","Скальпинг"],["structure","Структура"],["levels","Уровни"],
 ["magma","MAGMA"],["crowd","Стопы толпы"],["fundamental","Фундаменталка"],["events","События"]
];
const MAGMA_URL="https://tlap.io/w/magma/?device=desktop&embedded=true&lang=ru&magma=1&page=true&theme=light";
const CROWD_URL="https://tlap.io/en/tools/crowd-stop-loss-indicator";
const CALENDAR_URL="https://tlap.io/en/tools/economic-calendar";
const fmt=v=>v===null||v===undefined||v===""?"—":v;
function Panel({title,children}){return <section className="panel"><h2>{title}</h2>{children}</section>}
function Metric({label,value}){return <div className="metric"><span className="muted">{label}</span><b>{value}</b></div>}
function FrameCard({tf,r}){return <article className="tfcard">
 <div className="tfhead"><b>{tf}</b><span className={r?.status==="ok"?"live":"offline"}>{r?.status==="ok"?"DATA":"WAIT"}</span></div>
 {r?.status==="ok"?<><strong className="price">{fmt(r.price)}</strong><p><b>Режим:</b> {fmt(r.marketMode)}</p><div className="split"><b className="green">BUY {fmt(r.probability?.buy)}%</b><b className="red">SELL {fmt(r.probability?.sell)}%</b></div><p className="small muted">ADX: {fmt(r.adx?.value)} · тренд: {fmt(r.trendStrength)} ({fmt(r.adx?.direction)})</p><p className="small muted">Волатильность: {fmt(r.volatility)} · ATR(14): {fmt(r.atr)}</p><p className="small muted">{r.smt==="нет подтверждённой SMT"?"":fmt(r.smt)}</p></>:<p className="small muted">Ожидаем данные MT5</p>}
 </article>}
export default function Home(){
 const [data,setData]=useState(null),[error,setError]=useState(""),[tab,setTab]=useState("overview");
 useEffect(()=>{let alive=true;const load=async()=>{try{const res=await fetch("/api/monitor",{cache:"no-store"});if(!res.ok)throw new Error("HTTP "+res.status);const j=await res.json();if(alive){setData(j);setError("");}}catch(e){if(alive)setError(e.message||"Ошибка соединения");}};load();const id=setInterval(load,5000);return()=>{alive=false;clearInterval(id)}},[]);
 const reports=data?.reports||{};
 const ready=TFS.filter(tf=>reports[tf]?.status==="ok");
 const events=data?.events||[];
 const h4=reports.H4,h1=reports.H1,m15=reports.M15,m5=reports.M5,m1=reports.M1;
 const scalpReady=[h1,m15,m5,m1].every(r=>r?.status==="ok");

 return <main>
  <header className="top"><div><span className="status">READ-ONLY · EXNESS MT5</span><h1>GULSIYA GOLD AI</h1><p className="muted">XAUUSD / XAGUSD · Asia/Bishkek · без автоторговли</p></div><div className={data?.ok?"live":"offline"}>{data?.ok?"● FEED ONLINE":"○ WAITING FEED"}</div></header>
  <div className="grid summary">
   <Metric label="Пакетов MT5" value={data?.packetCount??"—"}/>
   <Metric label="Таймфреймов" value={ready.length+"/11"}/>
   <Metric label="Последний пакет" value={data?.lastReceived?new Date(data.lastReceived).toLocaleTimeString("ru-RU"):"—"}/>
   <Metric label="Хранилище" value={data?.persistence||"проверяется"}/>
  </div>
  <nav className="tabs">{TABS.map(([id,label])=><button key={id} className={tab===id?"tab active":"tab"} onClick={()=>setTab(id)}>{label}</button>)}</nav>
  {error&&<p className="warn">Не удалось обновить панель: {error}</p>}
  {tab==="overview"&&<><Panel title="Мультитаймфреймная картина"><p className="muted small">Для каждого таймфрейма отдельно: режим рынка, волатильность и оценка BUY/SELL. SMT показывает направление расхождения; подтверждение цены обязательно.</p><div className="tfgrid">{TFS.map(tf=><FrameCard key={tf} tf={tf} r={reports[tf]}/>)}</div></Panel><Panel title="Последние события">{events.length?events.slice(0,12).map((e,i)=><div className="event" key={e.key||i}><b>{e.timeframe} · {e.label||e.type}</b><span className="muted small">{e.price} · {e.at?new Date(e.at).toLocaleString("ru-RU"):""}</span></div>):<p className="muted">Пока нет подтверждённых событий.</p>}</Panel></>}
  {tab==="scalp"&&<><Panel title="Скальпинг XAUUSD"><p className="muted small">Оценка направления по каждому таймфрейму. Это расчётная оценка модели, а не статистически подтверждённая вероятность.</p><div className="reportgrid">{[["H4",h4],["H1",h1],["M15",m15],["M5",m5],["M1",m1]].map(([tf,r])=><div className="report" key={tf}><b>{tf}</b><span>Режим: {fmt(r?.marketMode)}</span><span>Волатильность: {fmt(r?.volatility)}</span><span>BUY: {fmt(r?.probability?.buy)}% · SELL: {fmt(r?.probability?.sell)}%</span><span>{fmt(r?.smt)}</span><span>ADX: {fmt(r?.adx?.value)} · сила: {fmt(r?.trendStrength)} · DI+/DI−: {fmt(r?.adx?.plusDI)}/{fmt(r?.adx?.minusDI)}</span><span>ATR(14): {fmt(r?.atr)} · Stochastic: {fmt(r?.stochastic?.k)}/{fmt(r?.stochastic?.d)}</span></div>)}</div><p className="muted small">BUY/SELL — расчётная оценка модели, не гарантированная статистическая вероятность. Вход только после подтверждения ценой и структуры; учитывай спред и новости.</p></Panel></>}
  {tab==="structure"&&<Panel title="Структура рынка по таймфреймам"><div className="reportgrid">{TFS.map(tf=>{const r=reports[tf];return <div className="report" key={tf}><b>{tf}</b><span>Тренд: {fmt(r?.trend)}</span><span>Состояние: {fmt(r?.structure)}</span><span>BOS: {fmt(r?.swings?.bos)}</span><span>HH: {fmt(r?.swings?.hh)} · HL: {fmt(r?.swings?.hl)}</span></div>})}</div></Panel>}
  {tab==="levels"&&<Panel title="Карта зон и уровней"><p className="muted small">Зоны рассчитаны по подтверждённым swing-high/swing-low из истории MT5; ширина зоны масштабируется от ATR(14). Исторические MN1/W1/D1/H4/H1 уровни будут помечаться своим исходным таймфреймом, когда будут переданы соответствующие свечи.</p><div className="reportgrid">{TFS.map(tf=>{const r=reports[tf];return <div className="report" key={tf}><b>{tf} · {fmt(r?.price)}</b><span>ADX: {fmt(r?.adx?.value)} · {fmt(r?.trendStrength)} тренд</span><span>ATR(14): {fmt(r?.atr)}</span><span>Сопротивления: {(r?.zones||[]).filter(z=>z.type==="сопротивление").slice(0,4).map(z=>z.low+"–"+z.high).join(" · ")||"—"}</span><span>Поддержки: {(r?.zones||[]).filter(z=>z.type==="поддержка").slice(0,4).map(z=>z.low+"–"+z.high).join(" · ")||"—"}</span><span>Закрытая свеча: {fmt(r?.candleAssessment?.events?.map(e=>e.event).join("; ")||"нет теста зоны")}</span></div>})}</div></Panel>}
  {tab==="magma"&&<Panel title="TLAP MAGMA · Order Book"><p className="muted small">Встроенная панель TLAP. Данные OANDA, не поток Exness. Если сайт запрещает встраивание, открой MAGMA отдельно.</p><p><a href={MAGMA_URL} target="_blank" rel="noreferrer">Открыть MAGMA на TLAP ↗</a></p><iframe title="TLAP MAGMA" src={MAGMA_URL} loading="lazy" referrerPolicy="no-referrer" style={{width:"100%",height:760,border:0,borderRadius:12,background:"#fff"}}/></Panel>}
  {tab==="crowd"&&<Panel title="TLAP Crowd Stop Loss"><p className="muted small">Скопления стопов по агрегированным данным OANDA. По документации TLAP обновление примерно раз в 30 минут с небольшой задержкой.</p><p><a href={CROWD_URL} target="_blank" rel="noreferrer">Открыть Crowd Stop Loss ↗</a></p><iframe title="TLAP Crowd Stop Loss" src={CROWD_URL} loading="lazy" referrerPolicy="no-referrer" style={{width:"100%",height:760,border:0,borderRadius:12,background:"#fff"}}/></Panel>}
  {tab==="fundamental"&&<><Panel title="Экономический календарь"><p className="muted small">Фильтруй USD и события высокого влияния. Перед новостью сравнивай прогноз, факт и предыдущее значение; направление реакции золота подтверждай по цене.</p><p><a href={CALENDAR_URL} target="_blank" rel="noreferrer">Открыть календарь TLAP ↗</a></p><iframe title="TLAP Economic Calendar" src={CALENDAR_URL} loading="lazy" referrerPolicy="no-referrer" style={{width:"100%",height:760,border:0,borderRadius:12,background:"#fff"}}/></Panel><Panel title="Официальные макроисточники"><ul><li><a href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" target="_blank" rel="noreferrer">ФРС · календарь FOMC</a></li><li><a href="https://www.bls.gov/schedule/news_release/" target="_blank" rel="noreferrer">BLS · CPI и занятость США</a></li><li><a href="https://www.bea.gov/news/schedule" target="_blank" rel="noreferrer">BEA · ВВП и PCE</a></li><li><a href="https://home.treasury.gov/resource-center/data-chart-center/interest-rates" target="_blank" rel="noreferrer">Минфин США · доходности облигаций</a></li><li><a href="https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm" target="_blank" rel="noreferrer">CFTC · позиционирование COT</a></li></ul><p className="muted small">Официальные публикации используются для проверки контекста; COT недельный и запаздывающий, не скальп-сигнал.</p></Panel></>}
  {tab==="events"&&<Panel title="События и уведомления"><div className="metric"><span className="muted">Telegram</span><b>{data?.telegram?.registered?"Подключён":"Ожидает /start в Telegram"}</b></div>{events.length?events.map((e,i)=><div className="event" key={e.key||i}><b>{e.timeframe} · {e.label||e.type}</b><span className="muted small">{e.price} · {e.at?new Date(e.at).toLocaleString("ru-RU"):""}</span></div>):<p className="muted">События появятся после подтверждённых сигналов.</p>}<p className="muted small">Уведомления формируются по BOS, SMT, дивергенции Stochastic и расширению волатильности. Отправка в Telegram отдельно проверяется по корректному chat ID.</p></Panel>}
  <footer className="muted small">Обновление панели каждые 5 секунд · {data?.lastReceived?new Date(data.lastReceived).toLocaleString("ru-RU"):"нет пакетов"} · Аналитика, не финансовая рекомендация.</footer>
 </main>
}
