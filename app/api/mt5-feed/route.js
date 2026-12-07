import { saveFeed, getState, addEvent } from "@/lib/state";
import { analyze } from "@/lib/analysis";
import { sendTelegram } from "@/lib/telegram";
export const runtime="nodejs";
const allowed=["M1","M2","M3","M5","M15","M30","H1","H4","D1","W1","MN1"];
export async function POST(request){
 const expected=process.env.MT5_INGEST_SECRET,supplied=request.headers.get("x-monitor-key");
 if(!expected||!supplied||supplied!==expected)return Response.json({ok:false,error:"Unauthorized"},{status:401});
 let p;try{p=await request.json()}catch{return Response.json({ok:false,error:"Invalid JSON"},{status:400})}
 if(!p||!allowed.includes(String(p.timeframe).toUpperCase())||!Array.isArray(p.gold)||!Array.isArray(p.silver))return Response.json({ok:false,error:"Expected supported timeframe and gold[]/silver[]"},{status:422});
 if(p.gold.length>300||p.silver.length>300||p.gold.length<20||p.silver.length<20)return Response.json({ok:false,error:"Each symbol must contain 20–300 bars"},{status:422});
 const s=await saveFeed(p),r=analyze(p),tf=String(p.timeframe).toUpperCase();
 const alerts=[];
 if(r.smt?.status==="bullish_smt"||r.smt?.status==="bearish_smt")alerts.push({type:"SMT",label:r.smt.label});
 if(r.stochastic?.divergence)alerts.push({type:"STOCHASTIC_DIVERGENCE",label:r.stochastic.divergence.type});
 if(r.liquidity?.sweepHigh)alerts.push({type:"LIQUIDITY_SWEEP_HIGH",label:"Снятие ликвидности над локальным максимумом"});
 if(r.liquidity?.sweepLow)alerts.push({type:"LIQUIDITY_SWEEP_LOW",label:"Снятие ликвидности под локальным минимумом"});
 if(r.consolidation?.breakout)alerts.push({type:"RANGE_BREAKOUT",label:"Выход из диапазона "+r.consolidation.breakout});
 for(const a of alerts){
  const key=[tf,a.type,p.gold.at(-1).time].join(":");
  const fresh=await addEvent({key,timeframe:tf,price:r.price,type:a.type,label:a.label,report:r});
  if(fresh&&p.notify===true){
   const msg=["🥇 GULSIYA GOLD · "+tf,a.label,"Цена закрытия: "+r.price,"Режим: "+r.regime,"Волатильность: "+r.volatility.state,"Структура: "+r.structure,"SMT: "+r.smt.label,"Только аналитика; не команда на вход."].join("\n");
   try{await sendTelegram(msg)}catch(e){console.error("Telegram alert failed",e)}
  }
 }
 return Response.json({ok:true,received:true,timeframe:tf,report:r,alerts,packetCount:s.packetCount,persistence:s.persistence||"memory_only"});
}
export async function GET(){
 const s=await getState();
 return Response.json({ok:true,packetCount:s.packetCount||0,lastReceived:s.lastReceived,timeframes:Object.keys(s.latest||{}),latest:Object.fromEntries(Object.entries(s.latest||{}).map(([k,v])=>[k,{goldBars:v.gold?.length||0,silverBars:v.silver?.length||0,notify:v.notify}])),persistence:s.persistence|| (process.env.BLOB_READ_WRITE_TOKEN?"vercel_blob":"memory_only")});
}
