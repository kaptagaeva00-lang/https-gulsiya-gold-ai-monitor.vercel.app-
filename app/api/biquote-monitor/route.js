import { analyze } from "@/lib/analysis";
import { FIXED_LEVELS, assessFixedLevels, levelConfluences } from "@/lib/fixed-levels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const TFS = ["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const INTERVALS = { M1:"1m",M2:"2m",M3:"3m",M5:"5m",M15:"15m",M30:"30m",H1:"1h",H4:"4h",D1:"1d",W1:"1w",MN1:"1M" };
const BASE = "https://biquote.io/api";
const first = (o, keys) => { for (const k of keys) if (o?.[k] !== undefined && o?.[k] !== null) return o[k]; return null; };

function epoch(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number" || /^\\d+(\\.\\d+)?$/.test(String(v))) {
    const n=Number(v); return Number.isFinite(n) ? Math.round(n < 1e11 ? n*1000 : n) : null;
  }
  let s=String(v);
  if (/^\\d{4}-\\d\\d-\\d\\d[ T]\\d\\d:\\d\\d/.test(s) && !/[zZ]|[+-]\\d\\d:?\\d\\d$/.test(s)) s=s.replace(" ","T")+"Z";
  const n=Date.parse(s); return Number.isFinite(n)?n:null;
}
function findRows(v, depth=0) {
  if (Array.isArray(v)) return v.length && (typeof v[0]==="object" || Array.isArray(v[0])) ? v : null;
  if (!v || typeof v!=="object" || depth>6) return null;
  for (const k of ["candles","ohlc","bars","data","results","items","history","prices"]) {
    const a=findRows(v[k],depth+1); if(a) return a;
  }
  for (const child of Object.values(v)) { const a=findRows(child,depth+1); if(a) return a; }
  return null;
}
function candle(r) {
  let time,open,high,low,close;
  if(Array.isArray(r)) { time=epoch(r[0]); [open,high,low,close]=r.slice(1,5).map(Number); }
  else if(r && typeof r==="object") {
    time=epoch(first(r,["time","timestamp","datetime","date","openTime","open_time","time_open","start","ts","t"]));
    open=Number(first(r,["open","o","Open"])); high=Number(first(r,["high","h","High"]));
    low=Number(first(r,["low","l","Low"])); close=Number(first(r,["close","c","Close"]));
  }
  if(!time || ![open,high,low,close].every(Number.isFinite)) return null;
  return {time,open,high,low,close};
}
async function getJson(url) {
  const res=await fetch(url,{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});
  const body=await res.text();
  if(!res.ok) throw new Error("HTTP "+res.status+" from "+url);
  try{return JSON.parse(body)}catch{throw new Error("Provider response is not JSON: "+url)}
}
async function candles(symbol, interval) {
  const url=BASE+"/"+symbol+"/ohlc?interval="+encodeURIComponent(interval)+"&limit=300";
  const payload=await getJson(url);
  const rows=findRows(payload)||[];
  return rows.map(candle).filter(Boolean).sort((a,b)=>a.time-b.time).slice(-300);
}
function statusError(results) { return results.filter(x=>x.status==="rejected").map(x=>String(x.reason?.message||x.reason)); }

export async function GET() {
  const started=Date.now();
  const jobs=TFS.map(async tf=>{
    const [gold,silver]=await Promise.all([candles("XAUUSD",INTERVALS[tf]),candles("XAGUSD",INTERVALS[tf])]);
    if(gold.length<30) throw new Error(tf+": Biquote XAUUSD returned only "+gold.length+" valid candles");
    const report=analyze({timeframe:tf,gold,silver},{silver});
    const levels=assessFixedLevels(tf,gold);
    return [tf,{...report,feedFresh:true,feedAgeSeconds:Math.max(0,Math.floor((Date.now()-gold.at(-1).time)/1000)),source:"Biquote",goldBars:gold.length,silverBars:silver.length,silverStatus:silverResult.status==="fulfilled"?"ok":"unavailable",barTime:gold.at(-1).time,levelsEvents:levels}];
  });
  const settled=await Promise.allSettled(jobs);
  const reports={};
  settled.forEach((x,i)=>{if(x.status==="fulfilled")reports[x.value[0]]=x.value[1];else reports[TFS[i]]={timeframe:TFS[i],status:"недостаточно данных",source:"Biquote",error:String(x.reason?.message||x.reason)};});
  const ready=TFS.filter(tf=>reports[tf]?.status==="ok");
  const quoteResult=await Promise.allSettled([getJson(BASE+"/XAUUSD"),getJson(BASE+"/news/market?symbol=XAUUSD"),getJson(BASE+"/calendar?countries=US&importance=high")]);
  const quote=quoteResult[0].status==="fulfilled"?quoteResult[0].value:null;
  const newsPayload=quoteResult[1].status==="fulfilled"?quoteResult[1].value:null;
  const calendarPayload=quoteResult[2].status==="fulfilled"?quoteResult[2].value:null;
  const newsRows=findRows(newsPayload)||[];
  const calendarRows=findRows(calendarPayload)||[];
  const events=ready.flatMap(tf=>(reports[tf].levelsEvents||[]).map(e=>({...e,timeframe:tf}))).slice(0,100);
  const latestPrice=first(quote,["price","last","close","value","mid","bid"]);
  return Response.json({
    ok:ready.length>0,source:"Biquote API",provider:"Biquote",fetchedAt:new Date().toISOString(),durationMs:Date.now()-started,
    timeframes:TFS,readyTimeframes:ready,missingTimeframes:TFS.filter(tf=>!ready.includes(tf)),reports,
    quote,price:Number.isFinite(Number(latestPrice))?Number(latestPrice):null,
    news:{ok:quoteResult[1].status==="fulfilled",items:newsRows.slice(0,50),error:quoteResult[1].status==="rejected"?String(quoteResult[1].reason?.message||"News unavailable"):null},
    calendar:{ok:quoteResult[2].status==="fulfilled",items:calendarRows.slice(0,100),error:quoteResult[2].status==="rejected"?String(quoteResult[2].reason?.message||"Calendar unavailable"):null},
    events,levels:FIXED_LEVELS,confluences:levelConfluences(),
    errors:statusError(settled),quoteError:quoteResult[0].status==="rejected"?String(quoteResult[0].reason?.message||"Quote unavailable"):null,
    timezone:"Asia/Bishkek",readOnly:true,
  },{headers:{"Cache-Control":"no-store, max-age=0"}});
}
