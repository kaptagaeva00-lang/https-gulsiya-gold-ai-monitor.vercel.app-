import { saveFeed, getState, addEvent } from "@/lib/state";
import { analyze } from "@/lib/analysis";
import { sendTelegram } from "@/lib/telegram";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const TFS=["M1","M2","M3","M5","M15","M30","H1","H4","D1","W1","MN1"];
function epoch(v){
 if(v===null||v===undefined||v==="")return null;
 if(typeof v==="number"||/^\\d+(\\.\\d+)?$/.test(String(v))){const n=Number(v);return Number.isFinite(n)?Math.round(n<1e11?n*1000:n):null;}
 let s=String(v).trim();if(/^\\d{4}\\.\\d{2}\\.\\d{2} /.test(s))s=s.replaceAll(".","-").replace(" ","T")+"Z";
 const n=Date.parse(s);return Number.isFinite(n)?n:null;
}
function normalizeBar(row){
 if(Array.isArray(row)){const time=epoch(row[0]),v=row.slice(1,5).map(Number);return time&&v.length===4&&v.every(Number.isFinite)?{time,open:v[0],high:v[1],low:v[2],close:v[3]}:null;}
 if(!row||typeof row!=="object")return null;
 const time=epoch(row.time??row.timestamp??row.openTime??row.open_time??row.date??row.t);
 const open=Number(row.open??row.o),high=Number(row.high??row.h),low=Number(row.low??row.l),close=Number(row.close??row.c);
 return time&&[open,high,low,close].every(Number.isFinite)?{...row,time,open,high,low,close}:null;
}
function suppliedKey(request){
 const auth=request.headers.get("authorization")||"";
 return request.headers.get("x-monitor-key")||request.headers.get("x-api-key")||(auth.toLowerCase().startsWith("bearer ")?auth.slice(7).trim():"");
}
export async function POST(request){
 const expected=process.env.MT5_INGEST_SECRET||process.env.EXNESS_MT5_SECRET||process.env.MT5_API_KEY;
 if(!expected)return Response.json({ok:false,error:"MT5 secret is not configured in Vercel. Set MT5_INGEST_SECRET."},{status:503});
 const supplied=suppliedKey(request);
 if(!supplied||supplied!==expected)return Response.json({ok:false,error:"Unauthorized: MT5 key does not match Vercel MT5_INGEST_SECRET."},{status:401});
 let payload;try{payload=await request.json();}catch{return Response.json({ok:false,error:"Invalid JSON"},{status:400});}
 const timeframe=String(payload?.timeframe||"").toUpperCase();
 if(!TFS.includes(timeframe))return Response.json({ok:false,error:"Unsupported timeframe",allowed:TFS},{status:422});
 if(!Array.isArray(payload?.gold))return Response.json({ok:false,error:"Expected gold[] candles from Exness MT5"},{status:422});
 const gold=payload.gold.map(normalizeBar).filter(Boolean).slice(-300);
 const silver=Array.isArray(payload.silver)?payload.silver.map(normalizeBar).filter(Boolean).slice(-300):[];
 if(gold.length<2)return Response.json({ok:false,error:"At least two valid XAUUSD candles are required",received:gold.length},{status:422});
 const clean={...payload,timeframe,gold,silver,source:"Exness MT5"};
 const state=await saveFeed(clean);
 const closedGold=gold.filter(x=>!x.isOpen),closedSilver=silver.filter(x=>!x.isOpen);
 const report=analyze({timeframe,gold:closedGold,silver:closedSilver},{gold:closedGold,silver:closedSilver});
 await addEvent({timeframe,price:report.price??gold.at(-1)?.close??null,structure:report.structure||report.swings?.trend||"—",key:timeframe+":"+String(gold.at(-1)?.time||"")});
 let telegram={sent:false};
 if(payload.notify===true&&report.price){
  const message=["🥇 GULSIYA EXNESS MT5 MONITOR · "+timeframe,"XAUUSD: "+report.price,"Структура: "+(report.structure||report.trend||"—"),"Режим: "+(report.marketMode||"—"),"ADX: "+(report.adx?.strength||"—"),"ATR: "+(report.atrState||report.atr||"—"),"SMT: "+(report.smt||"—"),"Только аналитика. Автоматические сделки не размещаются."].join("\\n");
  try{telegram=await sendTelegram(message);}catch(error){telegram={sent:false,error:String(error?.message||error)};}
 }
 return Response.json({ok:true,received:true,source:"Exness MT5",timeframe,goldBars:gold.length,silverBars:silver.length,report,telegram,packetCount:state.packetCount});
}
export async function GET(){
 const s=await getState();
 return Response.json({ok:true,source:"Exness MT5",authConfigured:Boolean(process.env.MT5_INGEST_SECRET||process.env.EXNESS_MT5_SECRET||process.env.MT5_API_KEY),packetCount:s.packetCount||0,lastReceived:s.lastReceived||null,timeframes:Object.keys(s.latest||{}),latest:Object.fromEntries(Object.entries(s.latest||{}).map(([tf,v])=>[tf,{goldBars:v.gold?.length||0,silverBars:v.silver?.length||0,receivedAt:v.receivedAt||null}]))},{headers:{"Cache-Control":"no-store"}});
}
