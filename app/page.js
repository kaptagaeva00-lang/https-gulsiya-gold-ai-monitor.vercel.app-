"use client";
import {useEffect,useState} from "react";
import {FIXED_LEVELS,APPROACH_USD,levelConfluences} from "@/lib/fixed-levels";

const TFS=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const ANALYSIS_GROUPS=[{id:"scalp",title:"SCALPING",tfs:["M1","M2","M3","M5"]},{id:"intraday",title:"INTRADAY",tfs:["M15","M30","H1"]},{id:"swing",title:"SWING",tfs:["H4","D1","W1","MN1"]}];
const TABS=[["overview","Общий обзор"],["regime","Режим рынка"],["analysis","Аналитика"],["structure","Структура"],["levels","Сильные HTF Levels"],["liquidity","Ликвидность"],["additional","Дополнительные уровни"],["fundamental","Фундаментальный анализ"],["sessions","Сессии / Kill Zones"],["events","События / Telegram"]];

const ZONES=[["Кыргызстан · UTC+6","Asia/Bishkek"],["Казахстан · UTC+5","Asia/Almaty"],["Узбекистан · UTC+5","Asia/Tashkent"],["ОАЭ","Asia/Dubai"],["Турция","Europe/Istanbul"],["Великобритания","Europe/London"],["Германия","Europe/Berlin"],["США · Нью-Йорк","America/New_York"],["США · Чикаго","America/Chicago"],["Япония","Asia/Tokyo"],["Сингапур","Asia/Singapore"],["Австралия","Australia/Sydney"],["Индия","Asia/Kolkata"],["Пакистан","Asia/Karachi"],["Бангладеш","Asia/Dhaka"],["Таиланд","Asia/Bangkok"],["Вьетнам","Asia/Ho_Chi_Minh"],["Китай","Asia/Shanghai"],["Южная Корея","Asia/Seoul"],["Гонконг","Asia/Hong_Kong"],["Саудовская Аравия","Asia/Riyadh"],["Катар","Asia/Qatar"],["Египет","Africa/Cairo"],["ЮАР","Africa/Johannesburg"],["Нигерия","Africa/Lagos"],["Кения","Africa/Nairobi"],["Франция","Europe/Paris"],["Швейцария","Europe/Zurich"],["Италия","Europe/Rome"],["Испания","Europe/Madrid"],["Польша","Europe/Warsaw"],["Украина","Europe/Kyiv"],["Россия · Москва","Europe/Moscow"],["Бразилия","America/Sao_Paulo"],["Канада · Торонто","America/Toronto"],["Мексика","America/Mexico_City"],["UTC","UTC"]];
const EN_TABS={overview:"Overview",regime:"Market regime",analysis:"Analysis",structure:"Structure",levels:"Strong HTF levels",liquidity:"Liquidity",additional:"Additional levels",fundamental:"Fundamental analysis",sessions:"Sessions / Kill Zones",events:"Events / Telegram",settings:"Settings"};
function Panel({title,children}){return <section className="panel"><h2>{title}</h2>{children}</section>;}
function tzOffset(tz,date=new Date()){return new Intl.DateTimeFormat("en-US",{timeZone:tz,timeZoneName:"shortOffset"}).formatToParts(date).find(x=>x.type==="timeZoneName")?.value?.replace("GMT","UTC")||"UTC"}
function zoneLabel(tz){return (ZONES.find(x=>x[1]===tz)?.[0]||tz)+" · "+tzOffset(tz)}
function localMinutes(zone,date=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date).map(x=>[x.type,x.value]));
 return Number(p.hour)*60+Number(p.minute);
}
function inLocalWindow(zone,start,end,date=new Date()){
 const n=localMinutes(zone,date),a=Number(start.split(":")[0])*60+Number(start.split(":")[1]),b=Number(end.split(":")[0])*60+Number(end.split(":")[1]);
 return a<b?n>=a&&n<b:n>=a||n<b;
}
function sessionCountdown(zone,active,open,close,date=new Date()){
 const n=localMinutes(zone,date),target=(active?close:open).split(":").reduce((h,m)=>Number(h)*60+Number(m)),delta=(target-n+1440)%1440;
 const h=Math.floor(delta/60),m=delta%60;return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");
}
function getSessionStatus(displayZone){
 const date=new Date(),rows=[
  {name:"Азия",zone:"Asia/Tokyo",open:"09:00",close:"18:00"},
  {name:"Лондон",zone:"Europe/London",open:"08:00",close:"17:00"},
  {name:"Нью-Йорк",zone:"America/New_York",open:"08:00",close:"17:00"}
 ];
 return rows.map(x=>{const active=inLocalWindow(x.zone,x.open,x.close,date);return {...x,active,localTime:date.toLocaleTimeString("ru-RU",{timeZone:x.zone,hour:"2-digit",minute:"2-digit"}),displayTime:date.toLocaleTimeString("ru-RU",{timeZone:displayZone,hour:"2-digit",minute:"2-digit"}),countdown:sessionCountdown(x.zone,active,x.open,x.close,date)};});
}
function dominance(r){const a=r?.adx;if(!a||!Number.isFinite(Number(a.plusDI))||!Number.isFinite(Number(a.minusDI)))return "недостаточно данных";return a.plusDI>a.minusDI?"покупатели преобладают":a.minusDI>a.plusDI?"продавцы преобладают":"покупатели и продавцы сбалансированы"}
const fmt=v=>v===null||v===undefined||v===""?"—":v;

function nearestLiquidity(r){
 const p=Number(r?.price);if(!Number.isFinite(p))return null;
 const rows=[
  ...(r?.levels?.above||[]).map(v=>({price:Number(v),side:"сверху",kind:"Ликвидность сверху"})),
  ...(r?.levels?.below||[]).map(v=>({price:Number(v),side:"снизу",kind:"Ликвидность снизу"})),
  ...(r?.levels?.equalHighs||[]).map(v=>({price:Number(v.price),side:"сверху",kind:"EQH"})),
  ...(r?.levels?.equalLows||[]).map(v=>({price:Number(v.price),side:"снизу",kind:"EQL"})),
  r?.swings?.swingHigh?{price:Number(r.swings.swingHigh),side:"сверху",kind:"Ликвидность сверху"}:null,
  r?.swings?.swingLow?{price:Number(r.swings.swingLow),side:"снизу",kind:"Ликвидность снизу"}:null
 ].filter(x=>x&&Number.isFinite(x.price)&&(x.side==="сверху"?x.price>p:x.price<p));
 return rows.sort((a,b)=>Math.abs(a.price-p)-Math.abs(b.price-p))[0]||null;
}
function eventMs(v){const n=Number(v);if(Number.isFinite(n)&&n>0)return n<1e11?n*1000:n;const p=Date.parse(v||"");return Number.isFinite(p)?p:0;}
function fixedLevelSnapshot(tf,data,price){
 const all=data?.fixedLevels||{},items=Object.entries(all).flatMap(([source,values])=>(values||[]).map(value=>({source,price:Number(value)}))).filter(x=>Number.isFinite(x.price));
 const above=items.filter(x=>x.price>price).sort((a,b)=>a.price-b.price)[0],below=items.filter(x=>x.price<price).sort((a,b)=>b.price-a.price)[0];
 const events=(data?.fixedLevelEvents||[]).filter(e=>e.timeframe===tf&&e.sourceTf===tf).sort((a,b)=>eventMs(b.barTime)-eventMs(a.barTime));
 const e=events[0];let state="Ожидание закрытия у уровня";
 if(e){
  const shared=(data?.fixedLevelConfluences||[]).find(c=>Math.abs(Number(c.price)-Number(e.price))<.011)?.timeframes||[tf];
  if(String(e.type).startsWith("WICK"))state="Фитиль вышел за "+fmt(e.price,2)+", но тело закрылось "+(Number(e.close)>Number(e.price)?"выше":"ниже")+". Пробой не подтверждён.";
  else if(String(e.type).includes("CLOSE_ABOVE"))state="Закрытие выше "+fmt(e.price,2)+": BUY-сценарий; искать вход после удержания/ретеста.";
  else if(String(e.type).includes("CLOSE_BELOW"))state="Закрытие ниже "+fmt(e.price,2)+": BUY-сценарий отменён. SELL-сценарий рассматривается после подтверждения.";
  if(shared.length>1)state+=" Совпадающие уровни: "+shared.join(" / ")+". Вероятность чистой отработки отдельного уровня ниже.";
 }
 return {above,below,state};
}
function tfDirection(r){return r?.trend==="бычья"?"BUY":r?.trend==="медвежья"?"SELL":(r?.probability?.buy??50)>=60?"BUY":(r?.probability?.sell??50)>=60?"SELL":"Смешанно";}
function horizonSummary(name,tfs,reports){const rows=tfs.map(tf=>reports[tf]).filter(r=>r?.status==="ok");if(!rows.length)return name+": нет данных";const dirs=rows.map(tfDirection),buy=dirs.filter(x=>x==="BUY").length,sell=dirs.filter(x=>x==="SELL").length;return name+": "+(buy>sell?"BUY преобладает":sell>buy?"SELL преобладает":"направления расходятся")+" · "+tfs.map(tf=>tf+" "+(reports[tf]?.status==="ok"?tfDirection(reports[tf]):"нет данных")).join(" / ");}
function breakoutAssessment(r){
 const bars=Array.isArray(r?.candles)?r.candles:[];
 if(bars.length<24)return "Недостаточно закрытых свечей для определения фазы";
 const base=bars.slice(-22,-2),prev=bars.at(-2),last=bars.at(-1);
 const hi=Math.max(...base.map(x=>Number(x.high))),lo=Math.min(...base.map(x=>Number(x.low)));
 const width=hi-lo,tol=Math.max((Number(r?.atr)||0)*.12,.01);
 const mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(a.length,1);
 const bbWidth=values=>{const m=mean(values),v=mean(values.map(x=>(x-m)**2));return m?4*Math.sqrt(v)/Math.abs(m):0};
 const closes=bars.map(x=>Number(x.close));
 const compressed=bbWidth(closes.slice(-20))<bbWidth(closes.slice(-40,-20))*.88;
 const rangeRecent=mean(bars.slice(-5).map(x=>Number(x.high)-Number(x.low)));
 const rangeBase=mean(base.slice(-10).map(x=>Number(x.high)-Number(x.low)));
 const expanding=rangeBase>0&&rangeRecent>rangeBase*1.2;
 const buyer=r?.adx?.direction==="покупатели",seller=r?.adx?.direction==="продавцы";
 const strength=!/слаб|формир/i.test(String(r?.adx?.strength||r?.trendStrength||""));
 const volUp=r?.volatilityChange==="расширяется"||r?.impulse?.state==="усиливается"||expanding;
 const upWick=Number(last.high)>hi&&Number(last.close)<=hi;
 const downWick=Number(last.low)<lo&&Number(last.close)>=lo;
 if(upWick)return "Ложный выход BUY: цена проколола верх диапазона и закрылась обратно внутри.";
 if(downWick)return "Ложный выход SELL: цена проколола низ диапазона и закрылась обратно внутри.";
 const up=Number(last.close)>hi,down=Number(last.close)<lo;
 const prevUp=Number(prev.close)>hi,prevDown=Number(prev.close)<lo;
 const green=Number(last.close)>Number(last.open),red=Number(last.close)<Number(last.open);
 if(up){
  if((prevUp||Number(last.low)<=hi+tol)&&volUp&&buyer&&strength&&green)return "Подтверждённый выход BUY: закрытие за диапазоном, движение усиливается, покупатели подтверждают направление.";
  return "Попытка выхода BUY: цена выше диапазона, но подтверждения пока недостаточно. Ждать удержания и закрытия.";
 }
 if(down){
  if((prevDown||Number(last.high)>=lo-tol)&&volUp&&seller&&strength&&red)return "Подтверждённый выход SELL: закрытие за диапазоном, движение усиливается, продавцы подтверждают направление.";
  return "Попытка выхода SELL: цена ниже диапазона, но подтверждения пока недостаточно. Ждать удержания и закрытия.";
 }
 const nearTop=hi-Number(last.close)<=width*.18&&Number(last.close)<=hi;
 const nearBottom=Number(last.close)-lo<=width*.18&&Number(last.close)>=lo;
 if(nearTop&&(buyer||green))return "Цена у верхней границы: покупатели давят, возможна попытка выхода BUY.";
 if(nearBottom&&(seller||red))return "Цена у нижней границы: продавцы давят, возможна попытка выхода SELL.";
 if(expanding&&r?.impulse?.direction)return "Расширение после диапазона: "+r.impulse.direction+"-импульс "+(r.impulse.state||"развивается")+".";
 if(compressed||r?.marketMode==="Консолидация"||r?.marketMode==="Затухание волатильности"||r?.marketMode==="Затухание импульса")return "Консолидация: цена остаётся внутри диапазона, рынок сжимается.";
 return "Цена внутри контрольного диапазона. Направленный выход пока не подтверждён.";
}
function FrameCard({tf,r,data,tz}){
 const ok=r?.status==="ok"&&r?.feedFresh!==false,liq=nearestLiquidity(r),isHtf=["MN1","W1","D1","H4","H1"].includes(tf),level=fixedLevelSnapshot(tf,data,Number(r?.price));
 const smt=/^SMT (BUY|SELL)$/.test(String(r?.smt||""))?r.smt:null;
 const stoch=r?.stochasticDivergence==="бычья"?"Stochastic BUY":r?.stochasticDivergence==="медвежья"?"Stochastic SELL":null;
 const dominance=r?.adx?.direction||"нет данных";
 return <article className="tfcard"><div className="tfhead"><b>{tf}</b><span className={ok?"live":"offline"}>{ok?"DATA":"WAIT"}</span></div>
 {ok?<><strong className="price">{fmt(r.price)}</strong><div className="split"><b className="green">BUY {fmt(r.probability?.buy)}%</b><b className="red">SELL {fmt(r.probability?.sell)}%</b></div>
 <p><b>Направление:</b> {tfDirection(r)} · <b>Режим:</b> {r.marketMode||"—"}</p><p><b>Структура:</b> {r.trend==="бычья"?"Восходящий тренд":r.trend==="медвежья"?"Нисходящий тренд":r.trend==="боковая/переходная"?"Переход / диапазон":"не определена"}</p>
 <p className="small muted">Покупатели / продавцы: {dominance} · сила движения: {r.trendStrength||"—"}</p>
 <p className="small muted">Волатильность: {r.volatility||"—"} · {r.volatilityChange||"—"}</p><p className="small muted">Рабочий диапазон: {fmt(r?.range?.low)} — {fmt(r?.range?.high)}</p>
 <p className="small muted">Импульс: {r.impulse?.direction?r.impulse.direction+" · "+r.impulse.state:r.marketMode==="Импульс"?"импульс":"нет нового импульса"}</p>
 <p className="small muted">Ближайшая ликвидность: {liq?liq.kind+" "+liq.side+" · "+fmt(liq.price)+" · "+fmt(Math.abs(liq.price-Number(r.price)))+" USD":"нет данных"}</p>
 {smt&&<p className="small">Подтверждение: <b>{smt}</b></p>}{stoch&&<p className="small">Подтверждение: <b>{stoch}</b></p>}
 {level&&<><p className="small muted">Ближайшие HTF уровни: {level.above?.source||"—"} {fmt(level.above?.price)} сверху · {level.below?.source||"—"} {fmt(level.below?.price)} снизу</p>{isHtf&&<p className="small">{level.state}</p>}</>}
 <p className="small muted">Последняя закрытая свеча: {r.barTime?new Date(r.barTime).toLocaleString("ru-RU",{timeZone:tz}):"—"}</p></>:<p className="small muted">Нет свежих данных EXNESS MT5 по этому таймфрейму.</p>}
 </article>;
}
export default function Home(){
 const [data,setData]=useState(null),[error,setError]=useState(""),[tab,setTab]=useState("overview"),[tz,setTz]=useState("Asia/Bishkek"),[lang,setLang]=useState("ru"),[country,setCountry]=useState("Кыргызстан"),[setup,setSetup]=useState(true);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem("gulsiya-monitor-preferences")||"null");if(saved){setLang(saved.lang||"ru");setTz(saved.tz||"Asia/Bishkek");setCountry(saved.country||"Кыргызстан");setSetup(false);}}catch{}},[]);
 const savePreferences=(nextLang,nextCountry,nextTz)=>{setLang(nextLang);setCountry(nextCountry);setTz(nextTz);localStorage.setItem("gulsiya-monitor-preferences",JSON.stringify({lang:nextLang,country:nextCountry,tz:nextTz}));setSetup(false);};
 useEffect(()=>{let alive=true;const load=async()=>{try{const res=await fetch("/api/monitor",{cache:"no-store"});if(!res.ok)throw new Error("HTTP "+res.status);const j=await res.json();if(alive){setData(j);setError("");}}catch(e){if(alive)setError(e.message||"Ошибка соединения");}};load();const id=setInterval(load,5000);return()=>{alive=false;clearInterval(id)}},[]);
 const reports=data?.reports||{};
 const phaseTFs=["M1","M5","M15","M30","H1","H4"].map(tf=>({tf,status:breakoutAssessment(reports[tf])}));
 const ready=TFS.filter(tf=>reports[tf]?.status==="ok");
 const events=data?.events||[];
 const sessions=getSessionStatus(tz);
 const h4=reports.H4,h1=reports.H1,m15=reports.M15,m5=reports.M5,m1=reports.M1;

 return <main>{setup&&<div className="setup-backdrop"><section className="setup-card"><span className="status">WELCOME</span><h2>GULSIYA PROFESSIONAL MARKET MONITOR</h2><p>Выберите язык интерфейса и страну для отображения времени.</p><label>Язык<select id="setup-lang" defaultValue="ru"><option value="ru">Русский</option><option value="en">English</option></select></label><label>Страна<select id="setup-zone" defaultValue="Asia/Bishkek">{ZONES.map(([label,value])=><option key={value} value={value}>{label} · {tzOffset(value)}</option>)}</select></label><button className="primary" onClick={()=>{const l=document.getElementById("setup-lang").value,z=document.getElementById("setup-zone").value,c=ZONES.find(x=>x[1]===z)?.[0].split(" · ")[0]||"UTC";savePreferences(l,c,z)}}>Продолжить</button></section></div>}
  <header className="top"><div><span className="status">READ-ONLY · EXNESS MT5</span><h1>GULSIYA PROFESSIONAL MULTI-TIMEFRAME MARKET MONITOR</h1><p className="muted">XAUUSD · {country} · {tzOffset(tz)}</p></div><div className="settings-inline"><label>Язык <select value={lang} onChange={e=>savePreferences(e.target.value,country,tz)}><option value="ru">Русский</option><option value="en">English</option></select></label><label>Страна / время <select value={tz} onChange={e=>{const z=e.target.value;const c=ZONES.find(x=>x[1]===z)?.[0].split(" · ")[0]||"UTC";savePreferences(lang,c,z)}}>{ZONES.map(([label,value])=><option key={value} value={value}>{label} · {tzOffset(value)}</option>)}</select></label><span className={data?.ok?"live":"offline"}>{data?.ok?"● FEED ONLINE":"○ WAITING FEED"}</span></div></header>
  <nav className="tabs">{TABS.map(([id,label])=><button key={id} className={tab===id?"tab active":"tab"} onClick={()=>setTab(id)}>{lang==="en"?(EN_TABS[id]||label):label}</button>)}</nav>
  {tab==="analysis"&&<><Panel title="Единая аналитика · скальпинг / интрадей / старшие периоды"><p className="muted small">Все 11 таймфреймов собраны в одной вкладке. Для каждого периода отдельно показываются режим, сила движения и перевес покупателей/продавцов, активность и волатильность, структура и ближайшая ликвидность по каждому периоду.</p><div className="reportgrid">{ANALYSIS_GROUPS.map(g=><section className="report" key={g.id}><b>{g.title} · {g.tfs.join(" / ")}</b>{g.tfs.map(tf=>{const r=reports[tf];return <div className="event" key={tf}><b>{tf} · {fmt(r?.marketMode||"Нет данных")}</b><span>BUY {fmt(r?.probability?.buy)}% · SELL {fmt(r?.probability?.sell)}%</span><span>Сила движения: {fmt(r?.trendStrength)} · {dominance(r)}</span><span>Активность: {fmt(r?.atrStrength)} · волатильность: {fmt(r?.volatility)} · {fmt(r?.volatilityChange)}</span><span>Структура: {fmt(r?.trend)} · BOS {fmt(r?.swings?.bos)} · CHoCH {fmt(r?.swings?.choch)}</span><span>Диапазон: {fmt(r?.range?.low)} — {fmt(r?.range?.high)}</span><span>Импульс: {r?.impulse?.direction?r.impulse.direction+" · "+r.impulse.state:"нет нового импульса"}</span></div>})}</section>)}</div></Panel><Panel title="Согласование старших и младших периодов"><div className="reportgrid"><div className="report"><b>Старший контекст</b><span>MN1 / W1 / D1: {fmt(reports.D1?.marketMode)} · {fmt(reports.W1?.trend)}</span><span>H4 / H1: {fmt(h4?.marketMode)} · {fmt(h1?.marketMode)}</span></div><div className="report"><b>Скальпинг относительно H1 / H4</b><span>{h4?.trend&&m5?.trend&&h4.trend===m5.trend?"M5 совпадает с H4 по направлению.":"M5 и H4 не имеют полного совпадения или данных."}</span><span>H1: {fmt(h1?.trend)} · M15: {fmt(m15?.trend)} · M5: {fmt(m5?.trend)}</span></div><div className="report"><b>Условие WAIT</b><span>Нет свежих данных, сила движения слабая, структура противоречива или цена находится в середине диапазона — не форсировать BUY/SELL.</span></div></div></Panel></>}
  {tab==="overview"&&<><Panel title="Общий мультитаймфреймный обзор"><div className="reportgrid"><div className="report"><b>HTF · MN1 / W1 / D1 / H4</b><span>{horizonSummary("HTF",["MN1","W1","D1","H4"],reports)}</span></div><div className="report"><b>Средний горизонт · H1 / M30 / M15</b><span>{horizonSummary("Средний",["H1","M30","M15"],reports)}</span></div><div className="report"><b>Скальпинг · M5 / M3 / M2 / M1</b><span>{horizonSummary("LTF",["M5","M3","M2","M1"],reports)}</span></div></div></Panel><Panel title="Полный анализ всех 11 таймфреймов"><div className="tfgrid">{TFS.map(tf=><FrameCard key={tf} tf={tf} r={reports[tf]} data={data} tz={tz}/>)}</div></Panel><Panel title="HTF-уровни: закрытия MN1 / W1 / D1 / H4 / H1"><div className="reportgrid">{["MN1","W1","D1","H4","H1"].map(tf=>{const x=fixedLevelSnapshot(tf,data,Number(reports[tf]?.price));return <div className="report" key={tf}><b>{tf}</b><span>Ближайший сверху: {x.above?.source||"—"} {fmt(x.above?.price)} · снизу: {x.below?.source||"—"} {fmt(x.below?.price)}</span><span>{x.state}</span></div>})}</div></Panel></>}
  {tab==="regime"&&<><Panel title="Режим рынка · единая картина по всем таймфреймам"><p className="muted small">Не нужно выбирать отдельный период: контекст, фаза, диапазон и тактика собраны на одном экране.</p><div className="reportgrid"><div className="report"><b>Состояние рынка</b><span>{fmt(h4?.marketMode)} · H4</span><span>{fmt(h1?.marketMode)} · H1</span><span>{fmt(m15?.marketMode)} · M15</span><span>{fmt(m5?.marketMode)} · M5</span></div><div className="report"><b>Фаза рынка</b><span>H1: {fmt(h1?.phase)}</span><span>M15: {fmt(m15?.phase)}</span><span>M5: {fmt(m5?.phase)}</span><span className="muted small">Аккумуляция / манипуляция / дистрибуция — вероятная фаза, не утверждение о скрытых действиях участников.</span></div><div className="report"><b>Рабочий диапазон</b><span>H1: {fmt(h1?.range?.low)} — {fmt(h1?.range?.high)}</span><span>M15: {fmt(m15?.range?.low)} — {fmt(m15?.range?.high)}</span><span>M5: {fmt(m5?.range?.low)} — {fmt(m5?.range?.high)}</span><span>Положение цены: {fmt(m5?.range?.location)}</span></div><div className="report"><b>Сила и активность</b><span>Сила движения H1: {fmt(h1?.trendStrength)} · {fmt(h1?.adx?.direction)}</span><span>Сила движения M15: {fmt(m15?.trendStrength)} · {fmt(m15?.adx?.direction)}</span><span>Активность M5: {fmt(m5?.atrStrength)} · {fmt(m5?.volatilityChange)}</span></div><div className="report"><b>Предупреждение</b><span>{"Не преследовать первую импульсную свечу. Дождаться закрытия, ретеста или подтверждения структуры."}</span></div><div className="report"><b>Общий вывод</b><span>{h4?.trend==="бычья"&&h1?.trend==="бычья"?"Старшие периоды поддерживают BUY. Приоритет — покупки после отката и подтверждения.":h4?.trend==="медвежья"&&h1?.trend==="медвежья"?"Старшие периоды поддерживают SELL. Приоритет — продажи после отката и подтверждения.":"Направления старших периодов расходятся. Снизить активность и ждать согласования."}</span></div></div><div className="reportgrid">{phaseTFs.map(x=><article className="report" key={x.tf}><b>{x.tf} · Фаза рынка</b><p>{x.status}</p></article>)}</div></Panel><Panel title="Все периоды одновременно"><div className="tfgrid">{TFS.map(tf=><FrameCard key={tf} tf={tf} r={reports[tf]} data={data} tz={tz}/>)}</div></Panel></>}
  {tab==="additional"&&<Panel title="Дополнительные уровни · Premium / Discount / OTE"><div className="tfgrid">{TFS.map(tf=>{const r=reports[tf],high=Number(r?.range?.high),low=Number(r?.range?.low),price=Number(r?.price),mid=(high+low)/2,ote=r?.ote;return <article className="tfcard" key={tf}><b>{tf}</b><p>Рабочий диапазон: {fmt(low)} — {fmt(high)}</p><p>Положение цены: {Number.isFinite(price)&&Number.isFinite(mid)?price>=mid?"Premium":"Discount":"—"}</p><p>OTE: {ote?fmt(ote.low)+" — "+fmt(ote.high)+" · "+ote.direction:"нет подтверждённых swing-точек"}</p></article>})}</div></Panel>}
  {tab==="fundamental"&&<><Panel title="Фундаментальный анализ XAUUSD"><p className="muted small">Показываются только события высокой важности. Время автоматически переводится в выбранный часовой пояс.</p><div className="reportgrid"><a className="report" href="#fund-today">① Фундаментальный анализ сегодня</a><a className="report" href="#fund-news">② Новости, влияющие на золото</a><a className="report" href="#fund-before">③ Прогноз до новостей</a><a className="report" href="#fund-after">④ Прогноз после новостей</a><a className="report" href="#fund-30">⑤ Прогноз на 30 дней</a><a className="report" href="#fund-combined">⑥ Фундаментальный + технический анализ</a></div></Panel><Panel title="① Фундаментальный анализ сегодня"><div id="fund-today"/><p><b>Фундаментальный уклон XAUUSD:</b> {fmt(data?.fundamental?.bias||"Недостаточно актуальных данных")}</p><p><b>Влияние:</b> {fmt(data?.fundamental?.impact||"—")} · <b>Уверенность:</b> {fmt(data?.fundamental?.confidence||"—")}</p><p className="muted small">Последнее обновление: {data?.fundamental?.updatedAt?new Date(data.fundamental.updatedAt).toLocaleString(lang==="en"?"en-US":"ru-RU",{timeZone:tz}):"источник новостей не подключён"}</p></Panel><Panel title="② Новости, влияющие на золото"><div id="fund-news"/>{data?.fundamental?.events?.length?data.fundamental.events.map((e,i)=><div className="event" key={e.id||i}><b>⭐⭐⭐ {e.title}</b><span>{e.time?new Date(e.time).toLocaleTimeString(lang==="en"?"en-US":"ru-RU",{timeZone:tz}):"Время уточняется"} · {e.goldDirection==="support"?"Благоприятно для золота":e.goldDirection==="pressure"?"Давление на золото":"Влияние не определено"}</span><span>Прогноз: {fmt(e.forecast)} · Предыдущее: {fmt(e.previous)} · Факт: {fmt(e.actual)}</span><span>Влияние: {fmt(e.impact)}</span></div>):<p className="muted">Нет подтверждённых событий высокой важности на сегодня. Лента не заполняется вымышленными новостями.</p>}</Panel><Panel title="③ Прогноз до новостей"><div id="fund-before"/><p>До публикации: время, прогноз, предыдущее значение и предварительный уклон XAUUSD. Технический фон фиксируется за 10 минут до новости; после выхода публикации он перепроверяется.</p></Panel><Panel title="④ Прогноз после новостей"><div id="fund-after"/><p>Факт: {fmt(data?.fundamental?.lastResult?.actual)} · Прогноз: {fmt(data?.fundamental?.lastResult?.forecast)} · Предыдущее: {fmt(data?.fundamental?.lastResult?.previous)}</p><p>Итог для XAUUSD: {fmt(data?.fundamental?.lastResult?.goldImpact||"Ожидание подтверждённой реакции")}</p></Panel><Panel title="⑤ Прогноз на 30 дней"><div id="fund-30"/><p>Сценарный прогноз XAUUSD на 30 дней: {fmt(data?.fundamental?.outlook30d||"Недостаточно актуальных данных для надёжного сценария")}.</p></Panel><Panel title="⑥ Фундаментальный + технический анализ"><div id="fund-combined"/><div className="reportgrid"><div className="report"><b>Фундаментальный фон</b><span>{fmt(data?.fundamental?.bias||"Недоступен без свежих новостных данных")}</span></div><div className="report"><b>Техническая картина</b><span>{fmt(data?.fundamental?.technicalBias||"Ожидает свежие данные MT5")}</span></div><div className="report"><b>Сопоставление</b><span>Совпадение направлений — сценарий согласован. Противоположные направления — конфликт и повышенный риск; ожидать подтверждения своей стратегии. При задержке любого источника итог не формируется.</span></div></div></Panel></>}
  {tab==="sessions"&&<><Panel title="Торговые сессии"><div className="reportgrid">{sessions.map(x=><article className="report" key={x.name}><b>{x.name}</b><span>{x.active?"АКТИВНА":"НЕ АКТИВНА"}</span><span>Локальное время: {x.localTime} · {x.zone}</span><span>Открытие / закрытие: {x.open}–{x.close}</span><span>{x.active?"До закрытия":"До открытия"}: {x.countdown}</span><span>Ваше время: {x.displayTime}</span></article>)}</div></Panel><Panel title="Kill Zones"><div className="reportgrid"><article className="report"><b>London Kill Zone</b><span>07:00–10:00 по времени Лондона</span><span>Проверять реакцию на уровни и ликвидность; время само по себе не подтверждает манипуляцию.</span></article><article className="report"><b>New York Kill Zone</b><span>08:30–11:00 по времени Нью-Йорка</span><span>Проверять импульс, закрытие свечей и подтверждение структуры.</span></article></div></Panel></>}

  {tab==="events"&&<Panel title="События и уведомления"><div className="metric"><span className="muted">Telegram</span><b>{data?.telegram?.registered?"Подключён":"Ожидает /start в Telegram"}</b></div>{events.length?events.map((e,i)=><div className="event" key={e.key||i}><b>{e.timeframe} · {e.label||e.type}</b><span className="muted small">{e.price} · {e.at?new Date(e.at).toLocaleString("ru-RU",{timeZone:tz}):""}</span></div>):<p className="muted">События появятся после подтверждённых сигналов.</p>}<p className="muted small">Telegram получает только новые подтверждённые, существенно изменившиеся и отменённые события. Неизменный обзор остаётся на сайте.</p></Panel>}
  <footer className="muted small">Обновление панели каждые 5 секунд · {zoneLabel(tz)} · {data?.lastReceived?new Date(data.lastReceived).toLocaleString(lang==="en"?"en-US":"ru-RU",{timeZone:tz}):"нет пакетов"} · Аналитика, не финансовая рекомендация.</footer>
 </main>
}
