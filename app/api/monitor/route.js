import { getState } from "@/lib/state";
import { analyze, buildTradeScenario } from "@/lib/analysis";
import { FIXED_LEVELS, assessFixedLevels, levelConfluences } from "@/lib/fixed-levels";
import { buildDojiLinesByTimeframe } from "@/lib/doji-lines";
export const dynamic="force-dynamic";
const TF_SECONDS={M1:60,M2:120,M3:180,M5:300,M15:900,M30:1800,H1:3600,H4:14400,D1:86400,W1:604800,MN1:2592000};
const TFS=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
function toMs(v){if(typeof v==="number")return v<1e11?v*1000:v;if(typeof v==="string"&&/^\d+$/.test(v)){const n=Number(v);return n<1e11?n*1000:n}const n=Date.parse(v);return Number.isFinite(n)?n:null}
function closedBars(tf,latest){const bars=Array.isArray(latest?.[tf]?.gold)?latest[tf].gold:[];return bars.some(b=>Object.prototype.hasOwnProperty.call(b||{},"isOpen"))?bars.filter(b=>b?.isOpen===false):bars}

function sessionRange(bars,tz,startMinute,endMinute){
  const parts=v=>Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(v)).map(x=>[x.type,x.value]));
  const nowParts=parts(Date.now()),today=nowParts.year+"-"+nowParts.month+"-"+nowParts.day,nowMinute=Number(nowParts.hour)*60+Number(nowParts.minute),groups=new Map();
  for(const b of bars){const time=toMs(b.time);if(!time)continue;const p=parts(time),minute=Number(p.hour)*60+Number(p.minute);if(minute<startMinute||minute>=endMinute)continue;const key=p.year+"-"+p.month+"-"+p.day,rows=groups.get(key)||[];rows.push({...b,__time:time});groups.set(key,rows);}
  const build=(date,rows)=>rows?.length?{high:Number(Math.max(...rows.map(x=>Number(x.high))).toFixed(3)),low:Number(Math.min(...rows.map(x=>Number(x.low))).toFixed(3)),count:rows.length,sessionDate:date,lastBarTime:rows.at(-1).__time,lastClose:Number(rows.at(-1).close)}:null;
  const started=nowMinute>=startMinute,current=started?build(today,groups.get(today)):null;
  const previousEntry=[...groups.entries()].filter(([date])=>date<today).sort((a,b)=>b[0].localeCompare(a[0]))[0];
  const previous=previousEntry?build(previousEntry[0],previousEntry[1]):null;
  const active=nowMinute>=startMinute&&nowMinute<endMinute,complete=nowMinute>=endMinute;
  return {high:current?.high??null,low:current?.low??null,count:current?.count??0,sessionDate:current?.sessionDate??(started?today:null),lastBarTime:current?.lastBarTime??null,active,complete,state:!started?"Ещё не началась":!current?"Ожидаем первые закрытые свечи":complete?"Диапазон сформирован":"Диапазон формируется",dayLabel:current?(complete?"Сегодняшняя сессия":"Сегодняшняя сессия · формируется"):previous?"Вчерашняя сессия · "+previous.sessionDate:"Не сформирована",previous};
}
function sessionLevelEvent(bars,range,side){
  if(range?.active)return {status:"Формируется — снятие ещё не оценивается",type:"FORMING",level:side==="high"?range.high:range.low,sessionDate:range.sessionDate};
  const ref=range?.complete&&range?.lastBarTime?range:range?.previous;
  if(!ref)return {status:"Уровень ещё не сформирован",type:"NONE"};
  const level=side==="high"?Number(ref.high):Number(ref.low),later=bars.filter(b=>toMs(b.time)>ref.lastBarTime).sort((a,b)=>toMs(a.time)-toMs(b.time));
  if(!later.length)return {status:"Не тронут",type:"NONE",level,sessionDate:ref.sessionDate};
  let previousClose=Number(ref.lastClose),run=0,lastEvent=null;
  for(const bar of later){
    const high=Number(bar.high),low=Number(bar.low),close=Number(bar.close);
    if(side==="high"&&high>level&&close<level){lastEvent={status:"Снято фитилём сверху · возврат внутрь",type:"SWEEP_BSL",time:bar.time,level};run=0;}
    else if(side==="low"&&low<level&&close>level){lastEvent={status:"Снято фитилём снизу · возврат внутрь",type:"SWEEP_SSL",time:bar.time,level};run=0;}
    else if(side==="high"&&close>level){run=previousClose>level?run+1:1;lastEvent={status:run>=2?"Закрепление выше · "+run+" закрытия M5":"Пробито закрытием M5 выше",type:run>=2?"ACCEPTED_ABOVE":"BODY_BREAK_ABOVE",time:bar.time,level};}
    else if(side==="low"&&close<level){run=previousClose<level?run+1:1;lastEvent={status:run>=2?"Закрепление ниже · "+run+" закрытия M5":"Пробито закрытием M5 ниже",type:run>=2?"ACCEPTED_BELOW":"BODY_BREAK_BELOW",time:bar.time,level};}
    else if((side==="high"&&close<=level)||(side==="low"&&close>=level))run=0;
    previousClose=close;
  }
  return lastEvent||{status:"Не тронут",type:"NONE",level,sessionDate:ref.sessionDate};
}

function londonPreNYRange(bars){
  const parts=(v,tz)=>Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(v)).map(x=>[x.type,x.value]));
  const boundary=(tz,y,m,d,h,minute)=>{const target=Date.UTC(y,m-1,d,h,minute);let guess=target;for(let i=0;i<4;i++){const p=parts(guess,tz),seen=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);guess+=target-seen;}return guess;};
  const now=Date.now(),groups=new Map();
  for(const bar of bars){const time=toMs(bar.time);if(!time||time>now)continue;const lp=parts(time,"Europe/London"),np=parts(time,"America/New_York"),lm=+lp.hour*60+ +lp.minute;if(lm<480||lm>=1020)continue;const nyOpen=boundary("America/New_York",+np.year,+np.month,+np.day,8,0);if(time>=nyOpen)continue;const key=lp.year+"-"+lp.month+"-"+lp.day,row=groups.get(key)||{key,bars:[],nyOpen};row.bars.push({...bar,__time:time});groups.set(key,row);}
  const row=[...groups.values()].sort((a,b)=>b.key.localeCompare(a.key))[0];
  if(!row?.bars.length)return {londonPreNYHigh:null,londonPreNYLow:null,londonPreNYState:"Недостаточно данных",londonPreNYHighState:"—",londonPreNYLowState:"—",londonPreNYDate:null};
  const high=Math.max(...row.bars.map(x=>+x.high)),low=Math.min(...row.bars.map(x=>+x.low)),locked=now>=row.nyOpen,post=bars.map(x=>({...x,__time:toMs(x.time)})).filter(x=>x.__time>=row.nyOpen&&x.__time<=now).sort((a,b)=>a.__time-b.__time);
  const sweptHigh=post.some(x=>+x.high>high&&+x.close<=high),sweptLow=post.some(x=>+x.low<low&&+x.close>=low),acceptedHigh=post.length>=2&&+post.at(-1).close>high&&+post.at(-2).close>high,acceptedLow=post.length>=2&&+post.at(-1).close<low&&+post.at(-2).close<low;
  return {londonPreNYHigh:Number(high.toFixed(3)),londonPreNYLow:Number(low.toFixed(3)),londonPreNYDate:row.key,londonPreNYLocked:locked,londonPreNYState:locked?"Зафиксирован на открытии Нью-Йорка":"Формируется до открытия Нью-Йорка",londonPreNYHighState:!locked?"Формируется":acceptedHigh?"Закрепление выше":sweptHigh?"Снята сверху · возврат внутрь":"Не снята",londonPreNYLowState:!locked?"Формируется":acceptedLow?"Закрепление ниже":sweptLow?"Снята снизу · возврат внутрь":"Не снята",londonPreNYSweep:!locked?null:sweptHigh&&sweptLow?"Двусторонний сбор ликвидности":sweptHigh?"Свип London High Нью-Йорком":sweptLow?"Свип London Low Нью-Йорком":"Свип не обнаружен"};
}

function buildLiquiditySnapshot(latest){
  const d=closedBars("D1",latest).at(-1),w=closedBars("W1",latest).at(-1),m=closedBars("MN1",latest).at(-1),m5=closedBars("M5",latest).slice(-500),rawD=Array.isArray(latest?.D1?.gold)?latest.D1.gold:[];
  const make=(tz,start,end)=>{const range=sessionRange(m5,tz,start,end);return {...range,highEvent:sessionLevelEvent(m5,range,"high"),lowEvent:sessionLevelEvent(m5,range,"low")};};
  return {PDH:d?.high??null,PDL:d?.low??null,PDClose:d?.close??null,PWH:w?.high??null,PWL:w?.low??null,PWClose:w?.close??null,PWTime:w?.time??null,PMH:m?.high??null,PML:m?.low??null,PMClose:m?.close??null,dailyOpen:rawD.at(-1)?.open??null,asia:make("Asia/Bishkek",360,720),london:make("Europe/London",480,1020),newYork:make("America/New_York",480,1020),...londonPreNYRange(m5)};
}
function dailyBias(reports,liquidity,priceValue){
  const d1=reports?.D1,h4=reports?.H4,price=Number(priceValue??reports?.M1?.price),open=Number(liquidity?.dailyOpen);
  if(d1?.status!=="ok"||h4?.status!=="ok"||d1?.feedFresh===false||h4?.feedFresh===false||!Number.isFinite(price)||!Number.isFinite(open))return {direction:"WAIT",label:"Daily Bias не определён",reason:"Недостаточно подтверждённых D1/H4 данных или Daily Open"};
  const bull=d1.trend==="бычья"&&h4.trend==="бычья",bear=d1.trend==="медвежья"&&h4.trend==="медвежья";
  if(bull&&price>open)return {direction:"BUY",label:"Приоритет BUY",reason:"D1 и H4 бычьи · цена выше Daily Open"};
  if(bear&&price<open)return {direction:"SELL",label:"Приоритет SELL",reason:"D1 и H4 медвежьи · цена ниже Daily Open"};
  if(bull)return {direction:"WAIT",label:"BUY-контекст · ожидание",reason:"D1 и H4 бычьи, но цена пока не закрепилась выше Daily Open"};
  if(bear)return {direction:"WAIT",label:"SELL-контекст · ожидание",reason:"D1 и H4 медвежьи, но цена пока не закрепилась ниже Daily Open"};
  return {direction:"WAIT",label:"Daily Bias смешанный",reason:"D1 и H4 не подтверждают одно направление"};
}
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
  const dojiSource=Object.fromEntries(TFS.map(tf=>[tf,{candles:closedBars(tf,s.latest||{})}]));
  const additionalLevels=buildDojiLinesByTimeframe(dojiSource,TFS);
  const dojiEvents=TFS.flatMap(tf=>additionalLevels[tf].flatMap(line=>{
    const out=[];
    if(line.barsAgo===0)out.push({type:"ADDITIONAL_LEVEL_FORMED",timeframe:tf,sourceTf:tf,price:line.price,at:line.candleTime,touches:line.touches,crossings:line.crossings,label:"Сформирован дополнительный уровень"});
    if(line.distance!=null&&line.distance<=3)out.push({type:"ADDITIONAL_LEVEL_APPROACH",timeframe:tf,sourceTf:tf,price:line.price,at:line.candleTime,distance:line.distance,barsAgo:line.barsAgo,label:"Приближение к дополнительному уровню"});
    return out;
  }));
  const liquidity=buildLiquiditySnapshot(s.latest||{}),freshReports=Object.fromEntries(Object.entries(reports).map(([tf,r])=>[tf,{...r,feedFresh:feedStatus[tf]?.fresh===true}])),dailyBiasResult=dailyBias(freshReports,liquidity,reports.M1?.price),scenario=buildTradeScenario(freshReports);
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
    additionalLevels,
    liquidity,
    dailyBias:dailyBiasResult,
    scenario,
    events:[...dojiEvents,...(s.events||[]).filter(e=>!String(e.type||"").startsWith("LEVEL_")||/^LEVEL_(APPROACH|WICK_TOUCH|BODY_CROSS)/.test(String(e.type||"")))].slice(0,30),
    persistence:s.persistence||"checking",
    persistenceWarning:s.persistence==="memory_only"?"Сохранение истории недоступно: хранилище временно приостановлено. Текущий поток MT5 принимается, но состояние может сбрасываться.":null,
    telegram:{registered:Boolean(s.telegramChatId)}
  });
}
