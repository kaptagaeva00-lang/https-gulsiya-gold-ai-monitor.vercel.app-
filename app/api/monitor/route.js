import { buildAllDojiLevels } from "@/lib/doji-levels";
import { getState } from "@/lib/state";
import { analyze } from "@/lib/analysis";
import { FIXED_LEVELS, assessFixedLevels, levelConfluences } from "@/lib/fixed-levels";
export const dynamic="force-dynamic";
const TF_SECONDS={M1:60,M2:120,M3:180,M5:300,M15:900,M30:1800,H1:3600,H4:14400,D1:86400,W1:604800,MN1:2592000};
const asArray=v=>Array.isArray(v)?v:Array.isArray(v?.items)?v.items:Array.isArray(v?.data)?v.data:[];
async function biquote(path){const r=await fetch("https://biquote.io/api"+path,{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(9000)});const body=await r.text();if(!r.ok)throw new Error("BIQUOTE HTTP "+r.status+": "+body.slice(0,120));return JSON.parse(body)}
function referenceLevels(reports){const d=reports.D1?.candles||[],w=reports.W1?.candles||[],m=reports.MN1?.candles||[],pd=d.at(-2),pw=w.at(-2),pm=m.at(-2),daily=d.at(-1);return {PDH:pd?.high??null,PDL:pd?.low??null,PWH:pw?.high??null,PWL:pw?.low??null,PMH:pm?.high??null,PML:pm?.low??null,dailyOpen:daily?.open??null,dailyGap:daily&&pd?Number((daily.open-pd.close).toFixed(3)):null,dailyGapState:daily&&pd?(daily.open>pd.close?"гэп вверх":daily.open<pd.close?"гэп вниз":"без гэпа"):"недостаточно данных"}}
export async function GET(){
  const s=await getState(),now=Date.now();
  const [newsResult,calendarResult]=await Promise.allSettled([biquote("/news/market?symbol=XAUUSD&maxResults=30"),biquote("/calendar?from="+encodeURIComponent(new Date(now-3*86400000).toISOString().slice(0,10))+"&to="+encodeURIComponent(new Date(now+30*86400000).toISOString().slice(0,10))+"&countries=US&importance=high&limit=500")]);
  const reports={},feedStatus={},levelEvents=[];
  for(const [tf,p] of Object.entries(s.latest||{})){
    const receivedAt=p.receivedAt||s.lastReceived;
    const ageSeconds=receivedAt?Math.max(0,Math.floor((now-Date.parse(receivedAt))/1000)):null;
    const staleAfter=(TF_SECONDS[tf]||60)*3;
    const fresh=ageSeconds!==null&&ageSeconds<=staleAfter;
    const report=analyze(p);
    const candles=Array.isArray(p.gold)?p.gold:[];
    reports[tf]={...report,candles,sessionBars:tf==="M5"?candles.slice(-288):undefined,feedAgeSeconds:ageSeconds,feedFresh:fresh};
    levelEvents.push(...assessFixedLevels(tf,candles).map(e=>({...e,timeframe:tf})));
    feedStatus[tf]={fresh,ageSeconds,staleAfter};
  }
  const freshTimeframes=Object.entries(feedStatus).filter(([,v])=>v.fresh).map(([tf])=>tf);
  const staleTimeframes=Object.entries(feedStatus).filter(([,v])=>!v.fresh).map(([tf])=>tf);
  const price=reports.M1?.price??reports.M5?.price??null,quoteAgeSeconds=feedStatus.M1?.ageSeconds??feedStatus.M5?.ageSeconds??null,quoteFresh=Boolean(feedStatus.M1?.fresh||feedStatus.M5?.fresh);
  const newsItems=newsResult.status==="fulfilled"?asArray(newsResult.value):[],calendarItems=calendarResult.status==="fulfilled"?asArray(calendarResult.value):[];
  return Response.json({
    ok:freshTimeframes.length>0,
    packetCount:s.packetCount||0,
    lastReceived:s.lastReceived,
    timeframes:Object.keys(reports),
    freshTimeframes,
    staleTimeframes,
    feedStatus,
    reports,price,quoteAgeSeconds,quoteFresh,readOnly:true,fetchedAt:new Date().toISOString(),
    levels:FIXED_LEVELS,confluences:levelConfluences(),referenceLevels:referenceLevels(reports),
    news:{items:newsItems},calendar:{items:calendarItems},
    sourceHealth:{provider:"Exness MT5 + BIQUOTE fundamentals",quote:quoteFresh?"ok":"stale_or_missing",candles:freshTimeframes.length+"/11",news:newsResult.status==="fulfilled"?"ok":"unavailable",calendar:calendarResult.status==="fulfilled"?"ok":"unavailable",newsError:newsResult.status==="rejected"?String(newsResult.reason?.message||newsResult.reason):null,calendarError:calendarResult.status==="rejected"?String(calendarResult.reason?.message||calendarResult.reason):null},
    dojiLevels: buildAllDojiLevels(s.latest||{}),
    events:[...levelEvents,...(s.events||[]).filter(e=>!String(e.type||"").startsWith("LEVEL_")||/^LEVEL_(APPROACH|WICK_TOUCH|BODY_CROSS)/.test(String(e.type||"")))].slice(0,60),
    persistence:s.persistence||"checking",
    persistenceWarning:s.persistence==="memory_only"?"Сохранение истории недоступно: хранилище временно приостановлено. Текущий поток MT5 принимается, но состояние может сбрасываться.":null,
    telegram:{registered:Boolean(s.telegramChatId)}
  });
}
