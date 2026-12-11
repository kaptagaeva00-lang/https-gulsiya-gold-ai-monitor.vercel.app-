import { buildAllDojiLevels } from "@/lib/doji-levels";
import { getState } from "@/lib/state";
import { analyze } from "@/lib/analysis";
import { FIXED_LEVELS, assessFixedLevels, levelConfluences } from "@/lib/fixed-levels";
export const dynamic="force-dynamic";
const TF_SECONDS={M1:60,M2:120,M3:180,M5:300,M15:900,M30:1800,H1:3600,H4:14400,D1:86400,W1:604800,MN1:2592000};
const TFS=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
function toMs(v){if(typeof v==="number")return v<1e11?v*1000:v;if(typeof v==="string"&&/^\d+$/.test(v)){const n=Number(v);return n<1e11?n*1000:n}const n=Date.parse(v);return Number.isFinite(n)?n:null}
function closedBars(tf,latest){const bars=Array.isArray(latest?.[tf]?.gold)?latest[tf].gold:[];return bars.some(b=>b?.isOpen===true)?bars.filter(b=>!b.isOpen):bars.slice(0,-1)}
function estimatePoc(bars){const rows=(bars||[]).filter(b=>[b?.high,b?.low,b?.close].every(v=>Number.isFinite(Number(v)))&&Number(b.tickVolume??b.tick_volume??b.volume)>0).slice(-120);if(rows.length<10)return null;const lo=Math.min(...rows.map(b=>Number(b.low))),hi=Math.max(...rows.map(b=>Number(b.high))),step=Math.max((hi-lo)/32,.001),bins=Array(32).fill(0);for(const b of rows){const p=(Number(b.high)+Number(b.low)+Number(b.close))/3,i=Math.max(0,Math.min(31,Math.floor((p-lo)/step)));bins[i]+=Number(b.tickVolume??b.tick_volume??b.volume)}const i=bins.indexOf(Math.max(...bins));return {price:Number((lo+(i+.5)*step).toFixed(3)),tickVolume:bins[i],method:"оценка по tickVolume свечей; не volume-at-price"}}
function sessionRange(bars,tz,startMinute,endMinute){if(!bars.length)return {high:null,low:null,count:0,state:"Нет истории"};const parts=v=>Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(v)).map(x=>[x.type,x.value])),groups=new Map();for(const b of bars){const t=toMs(b.time);if(!t)continue;const p=parts(t),m=Number(p.hour)*60+Number(p.minute);if(m<startMinute||m>=endMinute)continue;const key=p.year+"-"+p.month+"-"+p.day,rows=groups.get(key)||[];rows.push(b);groups.set(key,rows)}const selected=[...groups.entries()].sort((a,b)=>b[0].localeCompare(a[0]))[0];if(!selected)return {high:null,low:null,count:0,state:"Сессия ещё не сформировала диапазон"};const [sessionDate,rows]=selected;return {high:Number(Math.max(...rows.map(b=>Number(b.high))).toFixed(3)),low:Number(Math.min(...rows.map(b=>Number(b.low))).toFixed(3)),count:rows.length,sessionDate,state:rows.length>=3?"Диапазон по M5":"Мало закрытых M5 свечей"}}
function buildLiquiditySnapshot(latest){const d=closedBars("D1",latest).at(-1),w=closedBars("W1",latest).at(-1),m=closedBars("MN1",latest).at(-1),m5=closedBars("M5",latest).slice(-300);const rawD=Array.isArray(latest?.D1?.gold)?latest.D1.gold:[];const pocByTf=Object.fromEntries(TFS.map(tf=>[tf,estimatePoc(latest?.[tf]?.gold||[])]));return {PDH:d?.high??null,PDL:d?.low??null,PWH:w?.high??null,PWL:w?.low??null,PMH:m?.high??null,PML:m?.low??null,dailyOpen:rawD.at(-1)?.open??null,asia:sessionRange(m5,"Asia/Tokyo",540,1080),london:sessionRange(m5,"Europe/London",420,960),newYork:sessionRange(m5,"America/New_York",480,1020),pocByTf}}
export async function GET(){
  const s=await getState(),now=Date.now();
  const reports={},feedStatus={},fixedLevelEvents=[];
  for(const [tf,p] of Object.entries(s.latest||{})){
    const receivedAt=p.receivedAt||s.lastReceived;
    const ageSeconds=receivedAt?Math.max(0,Math.floor((now-Date.parse(receivedAt))/1000)):null;
    const staleAfter=(TF_SECONDS[tf]||60)*3;
    const fresh=ageSeconds!==null&&ageSeconds<=staleAfter;
    const report=analyze(p);
    reports[tf]={...report,feedAgeSeconds:ageSeconds,feedFresh:fresh};
    feedStatus[tf]={fresh,ageSeconds,staleAfter};
    fixedLevelEvents.push(...assessFixedLevels(tf,Array.isArray(p?.gold)?p.gold:[]).map(event=>({...event,timeframe:tf})));
  }
  const freshTimeframes=Object.entries(feedStatus).filter(([,v])=>v.fresh).map(([tf])=>tf);
  const staleTimeframes=Object.entries(feedStatus).filter(([,v])=>!v.fresh).map(([tf])=>tf);
  return Response.json({
    ok:freshTimeframes.length>0,
    packetCount:s.packetCount||0,
    lastReceived:s.lastReceived,
    timeframes:Object.keys(reports),
    freshTimeframes,
    staleTimeframes,
    feedStatus,
    reports,
    fixedLevels: FIXED_LEVELS,
    fixedLevelConfluences: levelConfluences(),
    fixedLevelEvents,
    dojiLevels: buildAllDojiLevels(s.latest||{}),
    liquidity: buildLiquiditySnapshot(s.latest||{}),
    events:(s.events||[]).filter(e=>!String(e.type||"").startsWith("LEVEL_")||/^LEVEL_(APPROACH|WICK_TOUCH|BODY_CROSS)/.test(String(e.type||""))).slice(0,30),
    persistence:s.persistence||"checking",
    persistenceWarning:s.persistence==="memory_only"?"Сохранение истории недоступно: хранилище временно приостановлено. Текущий поток MT5 принимается, но состояние может сбрасываться.":null,
    telegram:{registered:Boolean(s.telegramChatId)}
  });
}
