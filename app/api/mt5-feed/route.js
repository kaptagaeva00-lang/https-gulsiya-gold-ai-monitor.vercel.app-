import { saveFeed, getState, addEvent } from "@/lib/state";
import { analyze } from "@/lib/analysis";
import { sendTelegram } from "@/lib/telegram";
import { assessFixedLevels } from "@/lib/fixed-levels";
import { maybeSendSessionOutlook } from "@/lib/session-intelligence";
export const runtime="nodejs";
const allowed=["M1","M2","M3","M5","M15","M30","H1","H4","D1","W1","MN1"];

export async function POST(request){
  const expected=process.env.MT5_INGEST_SECRET,supplied=request.headers.get("x-monitor-key");
  if(!expected||!supplied||supplied!==expected)return Response.json({ok:false,error:"Unauthorized"},{status:401});
  let p;try{p=await request.json()}catch{return Response.json({ok:false,error:"Invalid JSON"},{status:400})}
  const tf=String(p?.timeframe||"").toUpperCase();
  if(!p||!allowed.includes(tf)||!Array.isArray(p.gold)||!Array.isArray(p.silver))return Response.json({ok:false,error:"Expected supported timeframe and gold[]/silver[]"}, {status:422});
  if(p.gold.length>300||p.silver.length>300||p.gold.length<20||p.silver.length<20)return Response.json({ok:false,error:"Each symbol must contain 20–300 bars"},{status:422});
  const s=await saveFeed({...p,timeframe:tf}),r=analyze({...p,timeframe:tf},p);
  // Session Outlook is sent once per session/day when a fresh MT5 packet arrives in the pre-open window.
  await maybeSendSessionOutlook(s);
  const alerts=[];
  if(r.swings?.bos==="вверх"||r.swings?.bos==="вниз")alerts.push({type:"BOS_"+r.swings.bos.toUpperCase(),label:"Пробой структуры "+r.swings.bos});
  if(r.stochasticDivergence==="бычья")alerts.push({type:"STOCHASTIC_DIVERGENCE",label:"Stochastic: БЫЧЬЯ ДИВЕРГЕНЦИЯ → искать BUY после подтверждения"});
  if(r.stochasticDivergence==="медвежья")alerts.push({type:"STOCHASTIC_DIVERGENCE",label:"Stochastic: МЕДВЕЖЬЯ ДИВЕРГЕНЦИЯ → искать SELL после подтверждения"});
  if(r.volatilityChange==="расширяется")alerts.push({type:"VOLATILITY_EXPANSION",label:"Волатильность расширяется"});
  for(const ev of assessFixedLevels(tf,p.gold)){
    const label=ev.type==="APPROACH"
      ? "Приближение к уровню "+ev.price+" (источник "+ev.sourceTf+", расстояние $"+ev.distance+")"
      : (ev.type.startsWith("WICK_")?"Касание уровня "+ev.price+" фитилём; закрытие ":"Пересечение уровня "+ev.price+" телом свечи; закрытие ")+(ev.type.endsWith("_ABOVE")?"выше":ev.type.endsWith("_BELOW")?"ниже":"на уровне")+" (источник "+ev.sourceTf+")";
    alerts.push({type:"LEVEL_"+ev.type+"_"+ev.sourceTf+"_"+ev.price,label,levelPrice:ev.price,sourceTf:ev.sourceTf});
  }
  // Initial MT5 synchronization uses notify:false: calculate the report but
  // do not emit historical Telegram alerts. Only newly closed bars notify.
  for(const a of (p.notify===true?alerts:[])){
    const barTime=p.gold.at(-1)?.time??s.lastReceived;
    const isApproach=a.type.startsWith("LEVEL_APPROACH_");
    const dedupeWindow=isApproach?Math.floor(Date.now()/1800000):barTime;
    const key=isApproach?["APPROACH",a.levelPrice??"",a.sourceTf??"",dedupeWindow].join(":"):[tf,a.type,a.levelPrice??"",a.sourceTf??"",barTime].join(":");
    const fresh=await addEvent({key,timeframe:tf,price:r.price,type:a.type,label:a.label,report:r});
    if(fresh){
      const higher=["H1","H4","D1","W1","MN1"].filter(x=>["H1","H4","D1","W1","MN1"].indexOf(x)>["H1","H4","D1","W1","MN1"].indexOf(tf)).map(x=>({tf:x,smt:s.latest?.[x]?analyze(s.latest[x]).smt:null})).filter(x=>x.smt&&x.smt!=="нет подтверждённой SMT"&&x.smt!=="недостаточно синхронных данных");
      const smtContext=higher.map(x=>x.tf+": "+x.smt).join(" · ");
      const msg=["🥇 GULSIYA GOLD · "+tf,a.label,"Цена: "+r.price,...(a.levelPrice!==undefined?["Уровень: "+a.levelPrice+" · источник "+a.sourceTf]:[]),...(smtContext?["SMT старших ТФ: "+smtContext]:[]),"Режим: "+r.marketMode,"Волатильность: "+r.volatility,"ADX: "+(r.adx?.value??"—")+" · тренд: "+(r.trendStrength||"—"),"ATR(14): "+(r.atr??"—"),"Структура: "+r.structure,...(r.smt==="нет подтверждённой SMT"||r.smt==="недостаточно синхронных данных"?[]:["SMT: "+r.smt]),"BUY "+r.probability?.buy+"% · SELL "+r.probability?.sell+"% (оценка модели, не гарантия)","SMT/Stochastic — фильтр, не команда на вход. Жди sweep и подтверждённый BOS/CHOCH на золоте."].join("\n");
      try{await sendTelegram(msg)}catch(e){console.error("Telegram alert failed",e)}
    }
  }
  return Response.json({ok:true,received:true,timeframe:tf,report:r,alerts,packetCount:s.packetCount,persistence:s.persistence||"memory_only"});
}
export async function GET(){
  const s=await getState();
  return Response.json({ok:true,packetCount:s.packetCount||0,lastReceived:s.lastReceived,timeframes:Object.keys(s.latest||{}),latest:Object.fromEntries(Object.entries(s.latest||{}).map(([k,v])=>[k,{goldBars:v.gold?.length||0,silverBars:v.silver?.length||0,notify:v.notify}])),persistence:s.persistence||(process.env.BLOB_READ_WRITE_TOKEN?"vercel_blob_private":"memory_only")});
}
