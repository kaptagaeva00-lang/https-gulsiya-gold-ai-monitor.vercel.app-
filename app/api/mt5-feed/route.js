import { saveFeed, getState, addEvent, setSignalState } from "@/lib/state";
import { analyze, buildTradeScenario } from "@/lib/analysis";
import { sendTelegram } from "@/lib/telegram";
import { assessFixedLevels, levelConfluences } from "@/lib/fixed-levels";

export const runtime="nodejs";
const allowed=["M1","M2","M3","M5","M15","M30","H1","H4","D1","W1","MN1"];
const HTF=["H1","H4","D1"];
const CONFIRMED_SMT=/^SMT (BUY|SELL)$/;

function confirmedStoch(value){
  if(value==="бычья")return "BUY";
  if(value==="медвежья")return "SELL";
  return null;
}
function levelAlert(ev,confluences){
  const shared=confluences.find(x=>Math.abs(Number(x.price)-Number(ev.price))<.011)?.timeframes||[ev.sourceTf];
  let label;
  if(String(ev.type).startsWith("WICK_")){
    label=ev.sourceTf+" · фитиль вышел за "+ev.price+", но свеча закрылась "+(Number(ev.close)>Number(ev.price)?"выше":"ниже")+". Пробой телом не подтверждён.";
  }else if(String(ev.type).includes("CLOSE_ABOVE")){
    label=ev.sourceTf+" закрылся выше HTF-уровня "+ev.price+" · BUY-сценарий. Ищем вход после удержания/ретеста.";
  }else{
    label=ev.sourceTf+" закрылся ниже HTF-уровня "+ev.price+" · BUY-сценарий отменён. SELL рассматривается после подтверждения.";
  }
  if(shared.length>1)label+=" Совпадение уровней "+shared.join(" / ")+": вероятность чистой отработки отдельного уровня ниже.";
  return label;
}

export async function POST(request){
  const expected=process.env.MT5_INGEST_SECRET,supplied=request.headers.get("x-monitor-key");
  if(!expected||!supplied||supplied!==expected)return Response.json({ok:false,error:"Unauthorized"},{status:401});
  let p;try{p=await request.json()}catch{return Response.json({ok:false,error:"Invalid JSON"},{status:400})}
  const tf=String(p?.timeframe||"").toUpperCase();
  if(!p||!allowed.includes(tf)||!Array.isArray(p.gold)||!Array.isArray(p.silver))return Response.json({ok:false,error:"Expected supported timeframe and gold[]/silver[]"}, {status:422});
  if(p.gold.length>300||p.silver.length>300||p.gold.length<20||p.silver.length<20)return Response.json({ok:false,error:"Each symbol must contain 20–300 bars"},{status:422});

  const before=await getState(),previous=before.signalStates?.[tf]||{},firstSnapshot=!before.signalStates?.[tf];
  const state=await saveFeed({...p,timeframe:tf});
  const report=analyze({...p,timeframe:tf},p),barTime=p.gold.at(-1)?.time??state.lastReceived;
  const nextState={...previous},candidates=[];

  const currentSmt=CONFIRMED_SMT.test(String(report.smt||""))?report.smt:null;
  if(!firstSnapshot&&currentSmt&&currentSmt!==previous.smt){
    if(previous.smt)candidates.push({type:"SMT_CANCEL",label:previous.smt+" — "+tf+" отменён, больше неактуален"});
    candidates.push({type:"SMT_APPEARED",label:currentSmt+" — "+tf});
  }else if(!firstSnapshot&&!currentSmt&&previous.smt){
    candidates.push({type:"SMT_CANCEL",label:previous.smt+" — "+tf+" отменён, больше неактуален"});
  }
  nextState.smt=currentSmt;

  const currentStoch=confirmedStoch(report.stochasticDivergence);
  if(!firstSnapshot&&currentStoch&&currentStoch!==previous.stoch){
    if(previous.stoch)candidates.push({type:"STOCHASTIC_CANCEL",label:"Дивергенция Stochastic "+previous.stoch+" — "+tf+" отменена, больше неактуальна"});
    candidates.push({type:"STOCHASTIC_APPEARED",label:"Дивергенция Stochastic "+currentStoch+" — "+tf});
  }else if(!firstSnapshot&&!currentStoch&&previous.stoch){
    candidates.push({type:"STOCHASTIC_CANCEL",label:"Дивергенция Stochastic "+previous.stoch+" — "+tf+" отменена, больше неактуальна"});
  }
  nextState.stoch=currentStoch;

  const bos=report.swings?.bos||null;
  if(!firstSnapshot&&bos&&bos!==previous.bos)candidates.push({type:"STRUCTURE_CHANGE",label:"BOS "+(bos==="вверх"?"BUY":"SELL")+" — "+tf});
  nextState.bos=bos;

  const impulse=report.impulse||{},impulseKey=impulse.direction&&impulse.state?impulse.direction+":"+impulse.state:null;
  if(!firstSnapshot&&impulse.direction&&impulse.state==="усиливается"&&impulseKey!==previous.impulse)candidates.push({type:"IMPULSE_STRENGTHENING",label:"Импульс "+impulse.direction+" усиливается — "+tf});
  if(!firstSnapshot&&impulse.direction&&impulse.state==="ослабевает"&&previous.impulse?.endsWith(":усиливается"))candidates.push({type:"IMPULSE_WEAKENING",label:"Импульс "+impulse.direction+" ослабевает — "+tf});
  nextState.impulse=impulseKey;
  if(firstSnapshot){await setSignalState(tf,nextState);return Response.json({ok:true,received:true,timeframe:tf,report,alerts:[],packetCount:state.packetCount,persistence:state.persistence||"memory_only"});}

  const allReports=Object.fromEntries(Object.entries(state.latest||{}).map(([key,value])=>{const age=value.receivedAt?Math.max(0,(Date.now()-Date.parse(value.receivedAt))/1000):Infinity;const maxAge=({M1:180,M2:360,M3:540,M5:900,M15:2700,M30:5400,H1:10800,H4:43200,D1:259200,W1:1814400,MN1:7776000})[key]||180;return [key,{...analyze(value),feedFresh:age<=maxAge}]}));
  const scenario=buildTradeScenario(allReports),previousScenario=before.signalStates?.TRADE_SCENARIO;
  let scenarioAlert=null;
  if(previousScenario&&previousScenario.key!==scenario.key){
    const label=(previousScenario.entryConfirmed&&!scenario.entryConfirmed?"MTF СЦЕНАРИЙ ОТМЕНЁН · ":"MTF ОБНОВЛЕНИЕ · ")+scenario.label+" · "+scenario.stages.map(x=>x.tf+": "+x.status).join(" | ");
    scenarioAlert={type:"TRADE_SCENARIO",label,key:"MTF_SCENARIO:"+scenario.key};
  }
  await setSignalState("TRADE_SCENARIO",{key:scenario.key,label:scenario.label,entryConfirmed:scenario.entryConfirmed});

  const confluences=levelConfluences();
  if(p.notify===true)for(const ev of assessFixedLevels(tf,p.gold)){
    if(ev.type==="APPROACH"&&!HTF.includes(tf))continue;
    if(ev.type!=="APPROACH"&&ev.sourceTf!==tf)continue;
    if(ev.type!=="APPROACH"&&!String(ev.type).startsWith("WICK_")&&!String(ev.type).startsWith("BODY_CROSS"))continue;
    const isApproach=ev.type==="APPROACH";
    const label=isApproach
      ?"Цена приближается к HTF-уровню "+ev.price+" ("+ev.sourceTf+", расстояние $"+ev.distance+")"
      :levelAlert(ev,confluences);
    const key=isApproach
      ?["APPROACH",tf,ev.sourceTf,ev.price,Math.floor(Date.now()/1800000)].join(":")
      :[tf,ev.type,ev.sourceTf,ev.price,barTime].join(":");
    const fresh=await addEvent({key,timeframe:tf,price:report.price,type:"LEVEL_"+ev.type+"_"+ev.sourceTf+"_"+ev.price,label,levelPrice:ev.price,sourceTf:ev.sourceTf,report});
    if(fresh)candidates.push({type:"HTF_LEVEL",label,key});
  }

  await setSignalState(tf,nextState);
  const outgoing=[];
  if(p.notify===true){
    for(const candidate of candidates){
      const key=candidate.key||[tf,candidate.type,candidate.label,barTime].join(":");
      if(candidate.type==="HTF_LEVEL"){outgoing.push(candidate);continue;}
      const fresh=await addEvent({key,timeframe:tf,price:report.price,type:candidate.type,label:candidate.label,report});
      if(fresh)outgoing.push(candidate);
    }
  }
  if(p.notify===true&&scenarioAlert){const fresh=await addEvent({key:scenarioAlert.key,timeframe:"MTF",type:scenarioAlert.type,label:scenarioAlert.label,price:report.price});if(fresh)outgoing.push(scenarioAlert);}
  if(outgoing.length){
    const message=["GULSIYA · EXNESS MT5 · "+tf,"Цена: "+report.price,...outgoing.map(x=>x.label)].join("\n");
    try{await sendTelegram(message)}catch(error){console.error("Telegram alert failed",error)}
  }
  return Response.json({ok:true,received:true,timeframe:tf,report,alerts:outgoing,packetCount:state.packetCount,persistence:state.persistence||"memory_only"});
}

export async function GET(){
  const state=await getState();
  return Response.json({ok:true,ingestConfigured:Boolean(process.env.MT5_INGEST_SECRET),persistenceConfigured:Boolean((process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL)&&process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.BLOB_READ_WRITE_TOKEN),packetCount:state.packetCount||0,lastReceived:state.lastReceived,timeframes:Object.keys(state.latest||{}),latest:Object.fromEntries(Object.entries(state.latest||{}).map(([tf,value])=>[tf,{goldBars:value.gold?.length||0,silverBars:value.silver?.length||0,notify:value.notify}])),persistence:state.persistence||(process.env.BLOB_READ_WRITE_TOKEN?"vercel_blob_private":"memory_only")});
}
