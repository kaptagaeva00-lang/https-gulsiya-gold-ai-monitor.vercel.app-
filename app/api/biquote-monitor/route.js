import { analyze } from "@/lib/analysis";
import { getState } from "@/lib/state";
import { FIXED_LEVELS, assessFixedLevels, levelConfluences } from "@/lib/fixed-levels";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const revalidate=0;
const BASE="https://biquote.io/api";
const TFS=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const TF_SECONDS={M1:60,M2:120,M3:180,M5:300,M15:900,M30:1800,H1:3600,H4:14400,D1:86400,W1:604800,MN1:2592000};
const asArray=v=>Array.isArray(v)?v:[];
function epoch(v){
 if(v===null||v===undefined||v==="")return null;
 if(typeof v==="number"||/^\\d+(\\.\\d+)?$/.test(String(v))){const n=Number(v);return Number.isFinite(n)?Math.round(n<1e11?n*1000:n):null;}
 let s=String(v).trim();if(/^\\d{4}\\.\\d{2}\\.\\d{2} /.test(s))s=s.replaceAll(".","-").replace(" ","T")+"Z";
 const n=Date.parse(s);return Number.isFinite(n)?n:null;
}
function normalizeBar(row){
 if(Array.isArray(row)){const time=epoch(row[0]),v=row.slice(1,5).map(Number);return time&&v.length===4&&v.every(Number.isFinite)?{time,open:v[0],high:v[1],low:v[2],close:v[3],tickVolume:Number(row[5]||0),isOpen:false}:null;}
 if(!row||typeof row!=="object")return null;
 const time=epoch(row.time??row.timestamp??row.openTime??row.open_time??row.date??row.t);
 const open=Number(row.open??row.o),high=Number(row.high??row.h),low=Number(row.low??row.l),close=Number(row.close??row.c);
 if(!time||![open,high,low,close].every(Number.isFinite))return null;
 return {time,open,high,low,close,tickVolume:Number(row.tickVolume??row.volume??row.tick_volume??0),isOpen:row.isOpen===true||row.is_open===true||row.forming===true};
}
function feedBars(feed,key){return asArray(feed?.[key]).map(normalizeBar).filter(Boolean).sort((a,b)=>a.time-b.time);}
async function getJson(path){
 const response=await fetch(BASE+path,{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(12000)});
 const body=await response.text();if(!response.ok)throw new Error("BIQUOTE HTTP "+response.status+": "+body.slice(0,180));return JSON.parse(body);
}
function macroRelevant(name){
  return /nonfarm payroll|non-farm payroll|payrolls|consumer price|\bCPI\b|core CPI|personal consumption expenditure|\bPCE\b|FOMC|federal funds rate|interest rate decision|fed chair|powell|unemployment rate|average hourly earnings|retail sales|ISM manufacturing|ISM services|JOLTS|initial jobless claims/i.test(String(name||""));
}
function dojiSnapshot(reports){
  const result={};
  for(const tf of ["MN1","W1","D1","H4","H1"]){
    const bars=asArray(reports?.[tf]?.candles).filter(b=>b&&Number.isFinite(+b.open)&&Number.isFinite(+b.close)&&Number.isFinite(+b.high)&&Number.isFinite(+b.low));
    result[tf]=bars.filter(b=>{const span=+b.high- +b.low;return span>0&&Math.abs(+b.close- +b.open)/span<=.10;}).slice(-30).map(b=>({time:b.time,price:Number(((+b.open+ +b.close)/2).toFixed(3)),open:+b.open,close:+b.close}));
  }
  return result;
}
function asiaSnapshot(reports){
 const bars=asArray(reports?.M5?.sessionBars),groups=new Map(),now=Date.now();
 for(const bar of bars){const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(new Date(bar.time)).map(x=>[x.type,x.value]));const hour=Number(parts.hour);if(hour<9||hour>=18)continue;const key=parts.year+"-"+parts.month+"-"+parts.day;const row=groups.get(key)||{key,year:Number(parts.year),month:Number(parts.month),day:Number(parts.day),bars:[]};row.bars.push(bar);groups.set(key,row)}
 const candidates=[...groups.values()].sort((a,b)=>b.key.localeCompare(a.key));const asia=candidates.find(x=>Date.UTC(x.year,x.month-1,x.day,9,0,0)<=now&&x.bars.length>=12);
 if(!asia)return {asiaHigh:null,asiaLow:null,asiaHighState:"Недостаточно данных M5",asiaLowState:"Недостаточно данных M5",asiaDate:null};
 const high=Math.max(...asia.bars.map(x=>Number(x.high))),low=Math.min(...asia.bars.map(x=>Number(x.low))),end=Date.UTC(asia.year,asia.month-1,asia.day,9,0,0),post=bars.filter(x=>Number(x.time)>=end&&Number(x.time)<=now);
 const sweptHigh=post.some(x=>Number(x.high)>high&&Number(x.close)<=high),sweptLow=post.some(x=>Number(x.low)<low&&Number(x.close)>=low);
 const acceptedHigh=post.length>=2&&Number(post.at(-1).close)>high&&Number(post.at(-2).close)>high,acceptedLow=post.length>=2&&Number(post.at(-1).close)<low&&Number(post.at(-2).close)<low;
 const highState=acceptedHigh?"Пробита вверх: два закрытия выше":sweptHigh?"Снята сверху: закрытие вернулось внутрь":"Не снята";
 const lowState=acceptedLow?"Пробита вниз: два закрытия ниже":sweptLow?"Снята снизу: закрытие вернулось внутрь":"Не снята";
 return {asiaHigh:Number(high.toFixed(3)),asiaLow:Number(low.toFixed(3)),asiaHighState:highState,asiaLowState:lowState,asiaDate:asia.key};
}
function referenceSnapshot(reports,openBar){
  const d=asArray(reports?.D1?.candles),w=asArray(reports?.W1?.candles);
  const now=new Date(),weekStart=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-((now.getUTCDay()+6)%7));
  const completedWeeks=w.filter(bar=>Number(bar.time)<weekStart),pd=d.at(-1),pw=completedWeeks.at(-1),dailyOpen=openBar?.open??null;
  return {PDL:pd?.low??null,PDH:pd?.high??null,PDClose:pd?.close??null,PWL:pw?.low??null,PWH:pw?.high??null,PWClose:pw?.close??null,dailyOpen:dailyOpen==null?null:Number(dailyOpen),dailyGap:dailyOpen!=null&&pd?.close!=null?Number((dailyOpen-pd.close).toFixed(3)):null,dailyGapState:dailyOpen==null||pd?.close==null?"недостаточно данных":dailyOpen>pd.close?"гэп вверх":dailyOpen<pd.close?"гэп вниз":"без гэпа",...asiaSnapshot(reports)};
}


export async function GET(){
 const started=Date.now(),state=await getState(),reports={};
 for(const tf of TFS){
  const feed=state.latest?.[tf],allGold=feedBars(feed,"gold"),allSilver=feedBars(feed,"silver");
  const gold=allGold.filter(b=>!b.isOpen).slice(-300),silver=allSilver.filter(b=>!b.isOpen).slice(-300);
  const receivedAt=feed?.receivedAt||state.lastReceived;
  const ageSeconds=receivedAt?Math.max(0,Math.floor((Date.now()-Date.parse(receivedAt))/1000)):null;
  const fresh=ageSeconds!==null&&Number.isFinite(ageSeconds)&&ageSeconds<=(TF_SECONDS[tf]||60)*3;
  const minimum=tf==="MN1"?12:30;
  if(gold.length<minimum){
   reports[tf]={timeframe:tf,status:"недостаточно данных",source:"Exness MT5",error:tf+": получено "+gold.length+" закрытых свечей; для расчёта нужно "+minimum,price:gold.at(-1)?.close??null,goldBars:gold.length,silverBars:silver.length,barTime:gold.at(-1)?.time??null,candles:gold.slice(-120),levelsEvents:assessFixedLevels(tf,gold),feedFresh:fresh,feedAgeSeconds:ageSeconds};
   continue;
  }
  const report=analyze({timeframe:tf,gold,silver},{gold,silver});
  reports[tf]={...report,source:"Exness MT5",feedFresh:fresh,feedAgeSeconds:ageSeconds,goldBars:gold.length,silverBars:silver.length,barTime:gold.at(-1).time,candles:gold.slice(-120),levelsEvents:assessFixedLevels(tf,gold),...(tf==="M5"?{sessionBars:allGold.slice(-288)}:{})};
 }
 const ready=TFS.filter(tf=>reports[tf]?.status==="ok");
 const quoteFeed=state.latest?.M1||state.latest?.M5||state.latest?.M15||null;
 const quoteBars=feedBars(quoteFeed,"gold"),lastBar=quoteBars.at(-1);
 const rawQuote=quoteFeed?.quote||quoteFeed?.tick||quoteFeed?.currentQuote||quoteFeed||{};
 const bid=Number(rawQuote.bid??rawQuote.Bid),ask=Number(rawQuote.ask??rawQuote.Ask);
 const supplied=Number(rawQuote.mid??rawQuote.price??rawQuote.last??rawQuote.lastPrice??rawQuote.close);
 const price=Number.isFinite(supplied)&&supplied>0?supplied:Number.isFinite(bid)&&bid>0&&Number.isFinite(ask)&&ask>0?(bid+ask)/2:lastBar?.close??null;
 const quoteTime=epoch(rawQuote.timestamp??rawQuote.time??rawQuote.time_msc??quoteFeed?.tickTime)||(quoteFeed?.receivedAt?Date.parse(quoteFeed.receivedAt):lastBar?.time??null);
 const quoteAgeSeconds=quoteTime?Math.max(0,Math.floor((Date.now()-quoteTime)/1000)):null,quoteFresh=quoteAgeSeconds!==null&&quoteAgeSeconds<=180;
 const quote=price==null?null:{bid:Number.isFinite(bid)&&bid>0?bid:null,ask:Number.isFinite(ask)&&ask>0?ask:null,mid:price,price,timestamp:quoteTime,stale:!quoteFresh,quoteAgeSeconds,marketState:rawQuote.marketState||rawQuote.session||"unknown"};
 const from=new Date(Date.now()-35*86400000).toISOString(),to=new Date(Date.now()+35*86400000).toISOString();
 const [newsResult,calendarResult]=await Promise.allSettled([
  getJson("/news/market?symbol=XAUUSD&language=ru&country=US&maxResults=30"),
  getJson("/calendar?from="+encodeURIComponent(from)+"&to="+encodeURIComponent(to)+"&countries=US&importance=high&limit=500")
 ]);
 const newsPayload=newsResult.status==="fulfilled"?newsResult.value:null,calendarPayload=calendarResult.status==="fulfilled"?calendarResult.value:null;
 const newsRows=Array.isArray(newsPayload)?newsPayload:asArray(newsPayload?.items??newsPayload?.articles??newsPayload?.data),cutoff=Date.now()-7*86400000;
 const news=newsRows.filter(item=>{
  const body=String(item.title||"")+" "+String(item.description||""),date=epoch(item.publishedAt??item.published_at??item.time??item.date);
  return /gold|bullion|precious metal|xau|federal reserve|fed |inflation|treasury yield|us dollar|dollar index|tariff|central bank|geopolit|золот|доллар|фрс|инфляц|доходност|ставк|федеральн|геополит|тариф/i.test(body)&&date!==null&&date>=cutoff;
 }).sort((a,b)=>(epoch(b.publishedAt??b.published_at??b.time??b.date)||0)-(epoch(a.publishedAt??a.published_at??a.time??a.date)||0)).slice(0,20);
 const calendarRows=Array.isArray(calendarPayload)?calendarPayload:asArray(calendarPayload?.items??calendarPayload?.events??calendarPayload?.data);
 const calendar=calendarRows.filter(event=>{
  const importance=String(event.importance??event.impact??"").toLowerCase(),high=importance==="high"||importance.includes("3")||importance.includes("важ");
  return high&&(event.countryCode==="US"||event.country_code==="US"||event.currency==="USD")&&macroRelevant(event.name||event.event||event.title);
 }).map(event=>{
  const name=String(event.name||event.event||event.title||"").toLowerCase(),actual=Number(event.actual),forecast=Number(event.forecast);
  if(event.actual==null||event.forecast==null||!Number.isFinite(actual)||!Number.isFinite(forecast))return {...event,goldImpact:"Ожидается публикация",goldDirection:"pending"};
  const delta=actual-forecast,jobs=/nonfarm|payroll|employment change|jobless claims/.test(name),unemployment=/unemployment rate/.test(name);
  const direction=delta===0?"neutral":(jobs?delta>0:unemployment?delta<0:delta>0)?"pressure":"support";
  return {...event,goldImpact:direction==="support"?"Благоприятно для золота":direction==="pressure"?"Создаёт давление на золото":"Нейтрально для золота",goldDirection:direction};
 }).slice(0,500);
 const events=[...(state.events||[]).slice(0,30),...ready.flatMap(tf=>(reports[tf].levelsEvents||[]).map(e=>({...e,timeframe:tf}))).slice(0,100)].slice(0,100);
 const d1=feedBars(state.latest?.D1,"gold"),dailyOpenValue=Number(state.latest?.D1?.dailyOpen??state.latest?.D1?.dayOpen);
 const dailyOpenBar=Number.isFinite(dailyOpenValue)&&dailyOpenValue>0?{open:dailyOpenValue}:d1.find(b=>b.isOpen)||d1.at(-1)||null;
 const errors=TFS.filter(tf=>reports[tf]?.status!=="ok").map(tf=>reports[tf]?.error||tf+": нет свежих данных");
 return Response.json({
  ok:ready.length>0,source:"Exness MT5",provider:"Exness MT5",fetchedAt:new Date().toISOString(),durationMs:Date.now()-started,
  timeframes:TFS,readyTimeframes:ready,missingTimeframes:TFS.filter(tf=>!ready.includes(tf)),reports,quote,price:price!==null&&price!==undefined&&Number.isFinite(Number(price))?Number(price):null,
  quoteFresh,quoteAgeSeconds,marketState:quote?.marketState??"unknown",
  news:{ok:newsResult.status==="fulfilled",items:news,error:newsResult.status==="rejected"?String(newsResult.reason?.message||newsResult.reason):null},
  calendar:{ok:calendarResult.status==="fulfilled",items:calendar,error:calendarResult.status==="rejected"?String(calendarResult.reason?.message||calendarResult.reason):null},
  events,levels:FIXED_LEVELS,confluences:levelConfluences(),referenceLevels:referenceSnapshot(reports,dailyOpenBar),
  sourceHealth:{provider:"Exness MT5",quote:quote?"ok":"unavailable",candles:ready.length+"/11",calendar:calendarResult.status==="fulfilled"?"ok":"unavailable",news:newsResult.status==="fulfilled"?"ok":"unavailable",lastQuoteTime:quoteTime},
  errors,quoteError:quote?null:"Ожидается котировка Exness MT5",timezone:"Asia/Bishkek",readOnly:true,packetCount:state.packetCount||0,lastReceived:state.lastReceived||null,persistence:state.persistence||"checking"
 },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
