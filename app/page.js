"use client";
import {useEffect,useState} from "react";
import {FIXED_LEVELS,APPROACH_USD,levelConfluences} from "@/lib/fixed-levels";
import SessionIntelligence from "./session-intelligence";

const TFS=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const TABS=[
 ["overview","Обзор"],["analysis","Аналитика"],["scalp","Режим рынка"],["structure","Структура"],["levels","Уровни"],
 ["crowd","Скопление ликвидности"],["doji","Doji Levels"],["fundamental","Фундаментальный анализ"],["sessions","Сессии AI"],["events","События"]
];
const fmt=v=>v===null||v===undefined||v===""?"—":v;
const adxSummary=r=>{
 const strength=r?.adx?.strength||r?.trendStrength;
 const direction=r?.adx?.direction||r?.trendDirection;
 const strengthLabel=({слабый:"тренд слабый",формируется:"тренд формируется",средний:"тренд средней силы",сильный:"тренд сильный"})[strength]||"сила тренда не определена";
 const directionLabel=direction==="вверх"?"покупатели преобладают":direction==="вниз"?"продавцы преобладают":"покупатели и продавцы сбалансированы";
 return `${strengthLabel} · ${directionLabel}`;
};
const DOJI_COLORS={MN1:"#c084fc",W1:"#60a5fa",D1:"#34d399",H4:"#fbbf24",H1:"#fb7185"};
function DojiChart({tf,entry,feedStatus}){
 const candles=entry?.candles||[],lines=entry?.lines||[];
 if(candles.length<2)return <article className="report"><b>{tf}</b><span className="muted">Нет достаточной истории MT5.</span></article>;
 const width=900,height=260,left=12,right=18,top=14,bottom=14;
 const highs=candles.map(x=>Number(x.high)).filter(Number.isFinite),lows=candles.map(x=>Number(x.low)).filter(Number.isFinite);
 const max=Math.max(...highs),min=Math.min(...lows),span=Math.max(max-min,.001);
 const y=value=>top+((max-Number(value))/span)*(height-top-bottom),step=(width-left-right)/candles.length;
 const color=DOJI_COLORS[tf]||"#9fb4d0",fresh=feedStatus?.[tf]?.fresh;
 return <article className="doji-card">
  <div className="doji-card-head"><div><b>{tf}</b><span className="muted small"> · {candles.length} закрытых свечей</span></div><div className="doji-meta"><b>{lines.length}</b><span className="muted small"> линий</span><span className={fresh?"live":"offline"}>{fresh?"DATA LIVE":"DATA STALE"}</span></div></div>
  <div className="doji-chart-wrap"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Doji midpoint levels on ${tf}`} className="doji-chart">
   {[0,1,2,3].map(i=>{const yy=top+(height-top-bottom)*i/3,price=max-span*i/3;return <g key={i}><line x1={left} x2={width-right} y1={yy} y2={yy} stroke="#253650" strokeDasharray="3 5"/><text x={width-right} y={Math.max(10,yy-4)} textAnchor="end" fill="#8fa2bf" fontSize="10">{price.toFixed(2)}</text></g>})}
   {candles.map((bar,i)=>{const o=Number(bar.open),cl=Number(bar.close),hi=Number(bar.high),lo=Number(bar.low);if(![o,cl,hi,lo].every(Number.isFinite))return null;const x=left+(i+.5)*step,up=cl>=o,candleColor=up?"#2ecb91":"#e56b78",bodyY=Math.min(y(o),y(cl)),bodyH=Math.max(1.3,Math.abs(y(o)-y(cl)));return <g key={String(bar.time||i)}><line x1={x} x2={x} y1={y(hi)} y2={y(lo)} stroke={candleColor}/><rect x={x-Math.max(1.2,step*.27)} y={bodyY} width={Math.max(2.4,step*.54)} height={bodyH} fill={candleColor}/></g>})}
   {lines.map((line,i)=>{const x1=left+(line.index+.5)*step,yy=y(line.price);return <g key={String(line.time||i)+":"+line.price}><line x1={x1} x2={width-right} y1={yy} y2={yy} stroke={color} strokeWidth="1.5"/><circle cx={x1} cy={yy} r="2.4" fill={color}/><text x={width-right-3} y={yy-4} textAnchor="end" fill={color} fontSize="10" stroke="#0b1425" strokeWidth="2.8" paintOrder="stroke">{Number(line.price).toFixed(2)}</text><title>{tf} · {line.time||"время не указано"} · середина тела {Number(line.price).toFixed(3)}</title></g>})}
  </svg></div><div className="doji-legend"><span style={{color}}>━ {tf} · середина тела доджи</span><span className="muted small">Линии продолжаются вправо</span></div>
 </article>;
}

function bqTime(value,mode){
 if(!value)return "время не указано";
 const d=new Date(value);if(!Number.isFinite(d.getTime()))return "время не указано";
 return mode&&mode!=="exact"?d.toLocaleDateString("ru-RU",{timeZone:"Asia/Bishkek"}):d.toLocaleString("ru-RU",{timeZone:"Asia/Bishkek",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
}
function BQEvent({event,mode}){
 const soon=event.time&&new Date(event.time).getTime()-Date.now()<=10*60*1000&&new Date(event.time).getTime()>=Date.now()&&!event.published;
 return <div className="report">
  <b>{event.name}</b>
  <span>{bqTime(event.time,event.timeMode)} · {event.country||"—"} · влияние: {event.impact||"—"}</span>
  <span>Предыдущее: {event.previous||"—"} · прогноз: {event.forecast||"—"} · факт: {event.actual||"ожидается"}</span>
  {event.revisedPrevious&&<span>Пересмотренное предыдущее: {event.revisedPrevious}</span>}
  <span><b>{event.pressure==="условно"?"Направление пока условное":"Давление на золото: "+event.pressure}</b> · {event.strength||""}</span>
  <span className="muted small">{event.explanation||""}</span>
  {soon&&<span className="warn"><b>Публикация в ближайшие 10 минут</b></span>}
 </div>;
}
 
function StrategyCard({tf,r,kind}){
 const ok=r?.status==="ok"&&r?.feedFresh!==false;
 if(!ok)return <div className="report"><b>{tf}</b><span className="muted">Нет свежих закрытых свечей MT5. Вероятности и сценарии не рассчитываются.</span></div>;
 const zones=Array.isArray(r.zones)?r.zones:[];
 const resistance=zones.find(z=>z.type==="сопротивление");
 const support=zones.find(z=>z.type==="поддержка");
 const buyStop=r.swings?.hl != null && Number.isFinite(Number(r.swings.hl))?r.swings.hl:support?.low;
 const sellStop=r.swings?.hh != null && Number.isFinite(Number(r.swings.hh))?r.swings.hh:resistance?.high;
 const fmtPrice=v=>Number.isFinite(Number(v))?Number(v).toFixed(2):"нет уровня";
 const buyEntry=resistance?("Закрытие свечи выше "+fmtPrice(resistance.high)+" и ретест сверху с удержанием."):"Ждать подтверждённый BOS вверх и ретест ближайшего сопротивления.";
 const sellEntry=support?("Закрытие свечи ниже "+fmtPrice(support.low)+" и ретест снизу с удержанием."):"Ждать подтверждённый BOS вниз и ретест ближайшей поддержки.";
 const buyCancel=Number.isFinite(Number(buyStop))?("Отмена BUY: закрытие ниже последнего HL / зоны "+fmtPrice(buyStop)+"."):"Отмена BUY: закрытие ниже последнего подтверждённого минимума.";
 const sellCancel=Number.isFinite(Number(sellStop))?("Отмена SELL: закрытие выше последнего HH / зоны "+fmtPrice(sellStop)+"."):"Отмена SELL: закрытие выше последнего подтверждённого максимума.";
 const buySL=Number.isFinite(Number(buyStop))?("За структурным минимумом "+fmtPrice(buyStop)+" с учётом спреда и ATR."):"За последним подтверждённым swing-low; уровень не рассчитан.";
 const sellSL=Number.isFinite(Number(sellStop))?("За структурным максимумом "+fmtPrice(sellStop)+" с учётом спреда и ATR."):"За последним подтверждённым swing-high; уровень не рассчитан.";
 return <div className="report">
  <div className="tfhead"><b>{tf} · {fmt(r.marketMode)}</b><span className="live">MT5 DATA</span></div>
  <div className="split"><b className="green">BUY {fmt(r.probability?.buy)}%</b><b className="red">SELL {fmt(r.probability?.sell)}%</b></div>
  <span>Структура: {fmt(r.trend)} · {fmt(r.structure)}</span>
  <span>ADX: {fmt(r.adx?.value)} · {adxSummary(r)}</span>
  <span>ATR: {fmt(r.atr)} · волатильность: {fmt(r.volatility)} ({fmt(r.volatilityChange)})</span>
  <span>Ликвидность сверху: {r.levels?.above?.length?r.levels.above.map(fmtPrice).join(" · "):"нет подтверждённых swing-high"}</span>
  <span>Ликвидность снизу: {r.levels?.below?.length?r.levels.below.map(fmtPrice).join(" · "):"нет подтверждённых swing-low"}</span>
  <span>Снятие экстремума: {fmt(r.liquiditySweep?.label)}</span>
  {kind!=="swing"&&<><span>Stochastic 5,3,3: %K {fmt(r.stochastic?.k)} · %D {fmt(r.stochastic?.d)} · дивергенция: {fmt(r.stochasticDivergence)}</span><span>SMT: {fmt(r.smt)}</span></>}
  <div className="divider"></div>
  <b className="green">BUY — условие</b><span>{buyEntry}</span><span>{buyCancel}</span><span>Stop Loss: {buySL}</span>
  <b className="red">SELL — условие</b><span>{sellEntry}</span><span>{sellCancel}</span><span>Stop Loss: {sellSL}</span>
  <span className="muted small">BUY/SELL — эвристическая оценка технических факторов, не проверенная статистическая вероятность. Вход не подтверждён до выполнения условий.</span>
 </div>;
}

function Panel({title,children}){return <section className="panel"><h2>{title}</h2>{children}</section>}
function Metric({label,value}){return <div className="metric"><span className="muted">{label}</span><b>{value}</b></div>}
function FrameCard({tf,r}){return <article className="tfcard">
 <div className="tfhead"><b>{tf}</b><span className={r?.status==="ok"&&r?.feedFresh!==false?"live":"offline"}>{r?.status==="ok"&&r?.feedFresh!==false?"DATA":r?.status==="ok"?"STALE":"WAIT"}</span></div>
 {r?.status==="ok"&&r?.feedFresh!==false?<><strong className="price">{fmt(r.price)}</strong><p><b>Режим:</b> {fmt(r.marketMode)}</p><div className="split"><b className="green">BUY {fmt(r.probability?.buy)}%</b><b className="red">SELL {fmt(r.probability?.sell)}%</b></div><p className="small"><b>{adxSummary(r)}</b></p><p className="small muted">ADX {fmt(r.adx?.value)} · +DI {fmt(r.adx?.plusDI)} · −DI {fmt(r.adx?.minusDI)}</p><p className="small muted">Волатильность: {fmt(r.volatility)} · ATR(14): {fmt(r.atr)}</p><p className="small muted">Stochastic 5,3,3 · %K {fmt(r.stochastic?.k)} / %D {fmt(r.stochastic?.d)} · {fmt(r.stochasticDivergence||"нет подтверждения")}</p><p className="small muted">{r.smt==="нет подтверждённой SMT"?"":fmt(r.smt)}</p></>:<p className="small muted">Нет свежих данных MT5 по этому таймфрейму</p>}
 </article>}
export default function Home(){
 const [data,setData]=useState(null),[error,setError]=useState(""),[tab,setTab]=useState("overview"),[fundamental,setFundamental]=useState(null),[analysisMode,setAnalysisMode]=useState("scalp");
 useEffect(()=>{let alive=true;const load=async()=>{try{const res=await fetch("/api/monitor",{cache:"no-store"});if(!res.ok)throw new Error("HTTP "+res.status);const j=await res.json();if(alive){setData(j);setError("");}}catch(e){if(alive)setError(e.message||"Ошибка соединения");}};load();const id=setInterval(load,5000);return()=>{alive=false;clearInterval(id)}},[]);
 useEffect(()=>{let alive=true;const load=async()=>{try{const res=await fetch("/api/fundamental",{cache:"no-store"});const j=await res.json();if(alive)setFundamental(j);}catch(e){if(alive)setFundamental({ok:false,status:"error",errors:["Не удалось получить данные BiQuote."]});}};load();const id=setInterval(load,60000);return()=>{alive=false;clearInterval(id)}},[]);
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
   <Metric label="Последний пакет" value={data?.lastReceived?new Date(data.lastReceived).toLocaleTimeString("ru-RU",{timeZone:"Asia/Bishkek"}):"—"}/>
   <Metric label="Хранилище" value={data?.persistence==="memory_only"?"Временное":data?.persistence||"проверяется"}/>
  </div>
  <nav className="tabs">{TABS.map(([id,label])=><button key={id} className={tab===id?"tab active":"tab"} onClick={()=>setTab(id)}>{label}</button>)}</nav>
  {error&&<p className="warn">Не удалось обновить панель: {error}</p>}{data?.persistenceWarning&&<p className="warn">{data.persistenceWarning}</p>}{data?.staleTimeframes?.length>0&&<p className="warn">Устаревшие данные MT5: {data.staleTimeframes.join(", ")}. Сигналы по этим ТФ временно не считаются актуальными.</p>}

  {tab==="analysis"&&<Panel title="Три горизонта аналитики XAUUSD">
   <div className="tabs">
    <button className={analysisMode==="scalp"?"tab active":"tab"} onClick={()=>setAnalysisMode("scalp")}>Скальпинг · M1–M5</button>
    <button className={analysisMode==="intraday"?"tab active":"tab"} onClick={()=>setAnalysisMode("intraday")}>Интрадей · M15–H4</button>
    <button className={analysisMode==="swing"?"tab active":"tab"} onClick={()=>setAnalysisMode("swing")}>Свинг · D1–MN1</button>
   </div>
   {analysisMode==="scalp"&&<><p className="muted small">Короткий горизонт. Используются только данные соответствующего таймфрейма; старшие ТФ служат контекстом, но их уровни не переносятся на младшие.</p><div className="reportgrid">{["M1","M2","M3","M5"].map(tf=><StrategyCard key={tf} tf={tf} r={reports[tf]} kind="scalp"/>)}</div></>}
   {analysisMode==="intraday"&&<><p className="muted small">Направление дня, структура M15/M30/H1/H4, сессионный контекст и реакция на новости. Предыдущие дневные high/low будут показаны только после подключения дневной истории.</p><div className="reportgrid">{["M15","M30","H1","H4"].map(tf=><StrategyCard key={tf} tf={tf} r={reports[tf]} kind="intraday"/>)}</div><div className="reportgrid"><div className="report"><b>Сессии</b><span>Азиатский диапазон, Лондон и Нью-Йорк: смотри раздел «Сессии AI». Время отображается по Бишкеку.</span></div><div className="report"><b>Новости</b><span>{fundamental?.today?.summary||"Нет свежего фундаментального уклона BiQuote."}</span><span>Ближайшее сильное событие: {fundamental?.before?.next?.name||"не найдено"} · {fundamental?.before?.next?.time?bqTime(fundamental.before.next.time):"время неизвестно"}</span></div></div></>}
   {analysisMode==="swing"&&<><p className="muted small">Долгосрочный горизонт. Техническая часть строится по D1/W1/MN1. Макроданные показываются только при наличии источника; отсутствующие ряды не заменяются предположениями.</p><div className="reportgrid">{["D1","W1","MN1"].map(tf=><StrategyCard key={tf} tf={tf} r={reports[tf]} kind="swing"/>)}</div><div className="reportgrid"><div className="report"><b>ФРС и процентные ставки</b><span>{(fundamental?.news||[]).filter(n=>/fed|federal reserve|powell|rate|interest/i.test(n.title+" "+n.description)).slice(0,5).map(n=>n.title).join(" · ")||"Нет подтверждённых свежих заголовков BiQuote."}</span></div><div className="report"><b>Доллар DXY и доходность облигаций</b><span>DATA NOT AVAILABLE — отдельные рыночные ряды пока не подключены.</span></div><div className="report"><b>Центральные банки и геополитика</b><span>{(fundamental?.news||[]).filter(n=>/central bank|reserve|gold|geopolit|war|sanction|iran|israel|ukraine|tariff/i.test(n.title+" "+n.description)).slice(0,5).map(n=>n.title).join(" · ")||"Подходящих новостей пока нет."}</span></div><div className="report"><b>Золотые ETF и COT</b><span>DATA NOT AVAILABLE — потоки ETF и отчёты COT ещё не подключены.</span></div><div className="report"><b>Недельный / месячный сценарий</b><span>Строится по D1/W1/MN1 структуре после получения свежих свечей. Макроуклон BiQuote: {fundamental?.combined?.bias||"не определён"}.</span></div></div></>}
   <p className="muted small">Важно: технические проценты сейчас — эвристический score текущего анализатора. Они не являются откалиброванной вероятностью исхода сделки. Уровни и стоп-ориентиры являются структурными расчётами по свечам, не рекомендацией открыть позицию.</p>
  </Panel>}

  {tab==="overview"&&<><Panel title="Мультитаймфреймная картина"><p className="muted small">Для каждого таймфрейма отдельно: режим рынка, волатильность и оценка BUY/SELL. SMT показывает направление расхождения; подтверждение цены обязательно.</p><div className="tfgrid">{TFS.map(tf=><FrameCard key={tf} tf={tf} r={reports[tf]}/>)}</div></Panel><Panel title="Последние события">{events.length?events.slice(0,12).map((e,i)=><div className="event" key={e.key||i}><b>{e.timeframe} · {e.label||e.type}</b><span className="muted small">{e.price} · {e.at?new Date(e.at).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}):""}</span></div>):<p className="muted">Пока нет подтверждённых событий.</p>}</Panel></>}
  {tab==="scalp"&&<><Panel title="Режим рынка · как работать сейчас"><p className="muted small">Режим оценивается по закрытым свечам и волатильности. Это контекст для выбора тактики, а не команда на вход.</p><div className="reportgrid">{[["H4",h4],["H1",h1],["M15",m15],["M5",m5],["M1",m1]].map(([tf,r])=><div className="report" key={tf}><b>{tf} · {fmt(r?.marketMode)}</b><span><b>{adxSummary(r)}</b></span><span className="muted small">ADX {fmt(r?.adx?.value)} · +DI {fmt(r?.adx?.plusDI)} · −DI {fmt(r?.adx?.minusDI)}</span><span>Структура: {fmt(r?.trend)}</span><span>Волатильность: {fmt(r?.volatility)} · ATR(14): {fmt(r?.atr)}</span><span>Stochastic 5,3,3: %K {fmt(r?.stochastic?.k)} / %D {fmt(r?.stochastic?.d)}</span><span>Дивергенция 5,3,3: {r?.stochasticDivergence==="нет подтверждённой"?"Нет подтверждения":fmt(r?.stochasticDivergence)}</span><span>SMT: {r?.smt==="нет подтверждённой SMT"?"":fmt(r?.smt)}</span><span>Тактика: {fmt(r?.scalpGuidance)}</span><span>Проверка ложного пробоя / снятия ликвидности: {fmt(r?.liquiditySweep?.label||"—")}</span></div>)}</div><p className="muted small">Зоны сверху/снизу — только техническая оценка локальных swing-high/swing-low. Это не реальные данные брокерских стоп-приказов и не карта чужих позиций.</p></Panel><Panel title="Как выбирать тактику"><div className="reportgrid"><div className="report"><b>Трендовый режим</b><span>Приоритет сделкам по направлению H1/H4. Ищем откат к уровню, реакцию и подтверждение на младшем ТФ. Не пытаться ловить разворот против подтверждённого импульса.</span></div><div className="report"><b>Консолидация / аккумуляция</b><span>Отмечать верхнюю и нижнюю границы диапазона. В середине диапазона преимущество хуже; рассматривать движение от границы к границе только после реакции и подтверждения.</span></div><div className="report"><b>Импульс / расширение волатильности</b><span>Не догонять длинную свечу и не входить против сильного импульса только потому, что цена кажется высокой или низкой. Ждать отката, повторного теста или новой структуры.</span></div><div className="report"><b>Возможная манипуляция / sweep</b><span>Если цена проколола недавний максимум/минимум фитилём и закрылась обратно внутри диапазона, отметить возможный сбор ликвидности. Это не доказывает манипуляцию и не означает разворот: ждать CHOCH/BOS и подтверждающую свечу.</span></div><div className="report"><b>Пробой диапазона</b><span>Не считать один прокол фитилём закреплением. Нужны закрытие свечи за границей и, по возможности, ретест с удержанием уровня.</span></div><div className="report"><b>Фундаментальный конфликт</b><span>Если новостной уклон и техническая структура расходятся либо скоро важная публикация, отметить повышенный риск и дождаться подтверждения своей стратегии.</span></div></div></Panel><Panel title="Оценка направления"><p className="muted small">BUY/SELL — внутренний эвристический score технических признаков, а не статистически проверенная вероятность и не прогноз точности.</p><div className="reportgrid">{[["H4",h4],["H1",h1],["M15",m15],["M5",m5],["M1",m1]].map(([tf,r])=><div className="report" key={tf}><b>{tf}</b><span>BUY {fmt(r?.probability?.buy)}% · SELL {fmt(r?.probability?.sell)}%</span><span>Уверенность модели: {fmt(r?.probability?.confidence)}%</span></div>)}</div></Panel></>}
  
  {tab==="structure"&&<><Panel title="Структура рынка по таймфреймам"><div className="reportgrid">{TFS.map(tf=>{const r=reports[tf];return <div className="report" key={tf}><b>{tf}</b><span>Тренд: {fmt(r?.trend)}</span><span>Состояние: {fmt(r?.structure)}</span><span>BOS: {fmt(r?.swings?.bos)}</span><span>HH: {fmt(r?.swings?.hh)} · HL: {fmt(r?.swings?.hl)}</span></div>})}</div></Panel><Panel title="SMT + Stochastic 5,3,3 · подтверждение"><p className="muted small">Стохастик — часть анализа структуры, а не отдельный торговый сигнал. Дивергенция отображается только после подтверждения закрытой свечой: красная для SELL, зелёная для BUY. Значения %K/%D показываются отдельно по каждому таймфрейму.</p><div className="reportgrid">{TFS.map(tf=>{const r=reports[tf],d=r?.stochasticDivergence;const label=d==="медвежья"?"SELL · подтверждённая медвежья дивергенция":d==="бычья"?"BUY · подтверждённая бычья дивергенция":d==="недостаточно истории"?"Недостаточно истории":"Нет подтверждённой дивергенции";return <div className="report" key={tf}><b>{tf}</b><span>Stochastic 5,3,3: %K {fmt(r?.stochastic?.k)} · %D {fmt(r?.stochastic?.d)}</span><span>{label}</span><span>SMT: {fmt(r?.smt||"нет подтверждения")}</span><span className="muted small">Только закрытые свечи. Стохастик не выдаёт BUY/SELL по зонам 80/20 без структуры и подтверждения.</span></div>})}</div></Panel></>}
  {tab==="levels"&&<Panel title="Только фиксированные уровни Gulsiya"><p className="muted small">Автоматические swing-зоны отключены в этом разделе. Источники уровней MN1/W1/D1/H4/H1 сохранены раздельно. Предупреждение о приближении: $3 на всех таймфреймах. Касание фитилём и закрытие свечи — отдельные события.</p><div className="reportgrid">{Object.entries(FIXED_LEVELS).map(([tf,values])=><div className="report" key={tf}><b>{tf} · {values.length} уровней</b><span>{values.map(v=>v.toFixed(2)).join(" · ")}</span></div>)}</div><h3>Совпадающие уровни</h3><div className="reportgrid">{levelConfluences().filter(x=>x.timeframes.length>1).map(x=><div className="report" key={x.price}><b>{x.price.toFixed(2)}</b><span>{x.timeframes.join(" + ")}</span></div>)}</div></Panel>}
  {tab==="doji"&&<Panel title="DOJI LEVELS · MN1 / W1 / D1 / H4 / H1"><p className="muted small">Отдельные горизонтальные линии через середину тела доджи: (Open + Close) / 2. Только MN1, W1, D1, H4 и H1. Используются исключительно закрытые свечи MT5. Доджи определяется как тело не более 10% полного диапазона свечи. Без торговых сигналов и дополнительных паттернов.</p><div className="doji-stack">{["MN1","W1","D1","H4","H1"].map(tf=><DojiChart key={tf} tf={tf} entry={data?.dojiLevels?.[tf]} feedStatus={data?.feedStatus}/>)}</div></Panel>}
  {tab==="crowd"&&<Panel title="Скопление ликвидности"><p className="muted small">Скопление ликвидности. Данные обновляются примерно раз в 30 минут и могут задерживаться. Они не поступают из MT5 Exness.</p><div className="notice"><b>DATA NOT AVAILABLE</b><p>Сейчас снимок данных о скоплении ликвидности недоступен. MT5 Exness не передаёт этот показатель. Панель не подменяет отсутствующие значения расчётными числами.</p><p>Последняя успешная загрузка: {fmt(data?.crowdLiquidity?.updatedAt?new Date(data.crowdLiquidity.updatedAt).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}):"нет данных")}.</p></div><p className="muted small">Когда снимок будет получен, здесь появятся цены зон, относительная концентрация сверху/снизу и время последнего обновления.</p></Panel>}
  {tab==="fundamental"&&<>
   <Panel title="Фундаментальный анализ XAUUSD">
    <div className="tfhead"><b>Фундаментальный аналитик · BiQuote</b><span className={fundamental?.ok?"live":"offline"}>{fundamental?.ok?"DATA LIVE":"DATA NOT AVAILABLE"}</span></div>
    <p className="muted small">Только сильные публикации (3 звезды / high impact) и новости, способные повлиять на золото. Время — Бишкек UTC+6. Обновление примерно раз в минуту. Источник данных календаря и новостей: BiQuote.</p>
    {fundamental?.updatedAt&&<p className="muted small">Обновлено: {bqTime(fundamental.updatedAt,"exact")} · событий: {fundamental.counts?.highImpactEvents??"—"} · новостей: {fundamental.counts?.news??"—"}</p>}
    {(fundamental?.errors||[]).map((x,i)=><p className="warn" key={i}>{x}</p>)}
    <div className="reportgrid">
     <a className="report" href="#fund-today">① Анализ сегодня</a><a className="report" href="#fund-news">② Новости по золоту</a><a className="report" href="#fund-before">③ Прогноз до новостей</a><a className="report" href="#fund-after">④ Анализ после новостей</a><a className="report" href="#fund-30">⑤ Горизонт 30 дней</a><a className="report" href="#fund-combined">⑥ Фундаментальный + технический</a>
    </div>
   </Panel>
   <Panel title="① Фундаментальный анализ сегодня"><div id="fund-today"/><p>{fundamental?.today?.summary||"Ожидаем данные BiQuote. Без свежих данных уклон не рассчитывается."}</p><div className="reportgrid">{(fundamental?.today?.events||[]).map(e=><BQEvent key={e.id} event={e}/>)}</div>{!fundamental?.today?.events?.length&&<p className="muted small">На текущий день нет подтверждённых высокоприоритетных публикаций в доступном окне.</p>}</Panel>
   <Panel title="② Новости, влияющие на золото"><div id="fund-news"/><p className="muted small">Отбираются новости о золоте, долларе, ФРС, доходностях, инфляции, заявлениях президента США и геополитике. Неподтверждённые заголовки не превращаются автоматически в BUY/SELL.</p><div className="reportgrid">{(fundamental?.news||[]).map((n,i)=><div className="report" key={n.url||n.title+i}><b>{n.title}</b><span className="muted small">{n.publisher} · {bqTime(n.publishedAt,"exact")}</span>{n.description&&<span>{n.description}</span>}<span className="muted small">Направление оценивается после проверки содержания и реакции рынка.</span></div>)}</div>{!fundamental?.news?.length&&<p className="muted">Подходящие новости BiQuote пока не поступили.</p>}</Panel>
   <Panel title="③ Прогноз до новостей"><div id="fund-before"/><p className="muted small">Для каждой публикации показываются прошлое значение, прогноз и условные сценарии. За 10 минут до события отметка появится автоматически при наличии точного времени.</p><div className="reportgrid">{(fundamental?.before?.events||[]).map(e=><BQEvent key={e.id} event={e}/>)}</div>{!fundamental?.before?.events?.length&&<p className="muted">Нет предстоящих сильных публикаций в доступном календаре.</p>}</Panel>
   <Panel title="④ Анализ после новостей"><div id="fund-after"/><p className="muted small">Сравнение факта с прогнозом. Пересмотренное предыдущее значение показывается отдельно. Первичная макрооценка не считается подтверждённой без реакции цены, доллара и доходностей.</p><div className="reportgrid">{(fundamental?.after?.events||[]).map(e=><BQEvent key={e.id} event={e}/>)}</div>{!fundamental?.after?.events?.length&&<p className="muted">Нет свежих фактических результатов по отобранным событиям.</p>}</Panel>
   <Panel title="⑤ Фундаментальный горизонт 30 дней"><div id="fund-30"/><p className="muted small">{fundamental?.thirtyDay?.note||"Сценарии будут построены по сильным публикациям ближайших 30 дней."}</p><div className="reportgrid">{(fundamental?.thirtyDay?.events||[]).map((e,i)=><div className="report" key={e.name+e.time+i}><b>{e.name}</b><span>{bqTime(e.time)}</span><span>Сценарий: {e.scenario}</span><span>Условное давление: {e.pressure}</span></div>)}</div></Panel>
   <Panel title="⑥ Фундаментальный + технический анализ"><div id="fund-combined"/><div className="reportgrid"><div className="report"><b>Фундаментальный фон</b><span>{fundamental?.combined?.bias||"Нет подтверждённого уклона"}</span></div><div className="report"><b>Техническая картина MT5</b><span>H4: {fmt(reports.H4?.marketMode)} · BUY {fmt(reports.H4?.probability?.buy)}% / SELL {fmt(reports.H4?.probability?.sell)}%</span><span>H1: {fmt(reports.H1?.marketMode)} · BUY {fmt(reports.H1?.probability?.buy)}% / SELL {fmt(reports.H1?.probability?.sell)}%</span><span>Структура: {fmt(reports.H1?.trend)} · SMT: {fmt(reports.H1?.smt)}</span></div><div className="report"><b>Итог сопоставления</b><span>{fundamental?.ok&&reports.H1?.status==="ok"&&reports.H4?.status==="ok"?"Фундаментальный фон сопоставляется с текущей структурой MT5. Если направления конфликтуют — повышенный риск и ожидание подтверждения.":"Итог не формируется: нужны свежие фундаментальные данные BiQuote и свечи MT5."}</span></div></div></Panel>
  </>}
  {tab==="sessions"&&<SessionIntelligence/>}
  {tab==="events"&&<Panel title="События и уведомления"><div className="metric"><span className="muted">Telegram</span><b>{data?.telegram?.registered?"Подключён":"Ожидает /start в Telegram"}</b></div>{events.length?events.map((e,i)=><div className="event" key={e.key||i}><b>{e.timeframe} · {e.label||e.type}</b><span className="muted small">{e.price} · {e.at?new Date(e.at).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}):""}</span></div>):<p className="muted">События появятся после подтверждённых сигналов.</p>}<p className="muted small">Уведомления формируются по BOS, SMT, дивергенции Stochastic и расширению волатильности. Отправка в Telegram отдельно проверяется по корректному chat ID.</p></Panel>}
  <footer className="muted small">Обновление панели каждые 5 секунд · время Бишкека UTC+6 · {data?.lastReceived?new Date(data.lastReceived).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}):"нет пакетов"} · Аналитика, не финансовая рекомендация.</footer>
 </main>
}
