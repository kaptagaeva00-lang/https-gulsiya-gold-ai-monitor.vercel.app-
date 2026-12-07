const mean = (xs) => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
const n = (v) => Number(v);
const round = (v,d=3) => Number.isFinite(v) ? Number(v.toFixed(d)) : null;
const valid = (b) => b && [b.open,b.high,b.low,b.close].every(v=>Number.isFinite(n(v)));

function trueRanges(bars) {
  return bars.slice(1).map((b,i)=>Math.max(n(b.high)-n(b.low),Math.abs(n(b.high)-n(bars[i].close)),Math.abs(n(b.low)-n(bars[i].close))));
}
function atrSeries(bars, period=14) {
  const tr=trueRanges(bars), out=[];
  for(let i=0;i<tr.length;i++) out.push(mean(tr.slice(Math.max(0,i-period+1),i+1)));
  return out;
}
function stochasticSeries(bars,period=14) {
  return bars.map((b,i)=>{
    const w=bars.slice(Math.max(0,i-period+1),i+1), hi=Math.max(...w.map(x=>n(x.high))), lo=Math.min(...w.map(x=>n(x.low)));
    return hi===lo?50:100*(n(b.close)-lo)/(hi-lo);
  });
}
function adxValue(bars,period=14) {
  if(bars.length<period+2) return null;
  const rows=[];
  for(let i=1;i<bars.length;i++){
    const up=n(bars[i].high)-n(bars[i-1].high), down=n(bars[i-1].low)-n(bars[i].low);
    const tr=Math.max(n(bars[i].high)-n(bars[i].low),Math.abs(n(bars[i].high)-n(bars[i-1].close)),Math.abs(n(bars[i].low)-n(bars[i-1].close)));
    rows.push({tr, plus:up>down&&up>0?up:0, minus:down>up&&down>0?down:0});
  }
  const tail=rows.slice(-period), sumTr=mean(tail.map(x=>x.tr))*period;
  if(!sumTr) return 0;
  const p=100*tail.reduce((s,x)=>s+x.plus,0)/sumTr, m=100*tail.reduce((s,x)=>s+x.minus,0)/sumTr;
  return p+m===0?0:100*Math.abs(p-m)/(p+m);
}
function pivots(bars,span=2) {
  const highs=[],lows=[];
  for(let i=span;i<bars.length-span;i++){
    const h=n(bars[i].high),l=n(bars[i].low);
    if(bars.slice(i-span,i+span+1).every((b,j)=>j===span||h>n(b.high))) highs.push({i,price:h,time:bars[i].time});
    if(bars.slice(i-span,i+span+1).every((b,j)=>j===span||l<n(b.low))) lows.push({i,price:l,time:bars[i].time});
  }
  return {highs,lows};
}
function divergence(bars, stoch, ps) {
  const check=(points,kind)=>{
    if(points.length<2) return null;
    const [a,b]=points.slice(-2), sa=stoch[a.i], sb=stoch[b.i];
    if(kind==="low" && b.price<a.price && sb>sa+3) return {type:"regular_bullish",pricePoints:[a.price,b.price],oscillator:[round(sa,1),round(sb,1)]};
    if(kind==="high" && b.price>a.price && sb<sa-3) return {type:"regular_bearish",pricePoints:[a.price,b.price],oscillator:[round(sa,1),round(sb,1)]};
    if(kind==="low" && b.price>a.price && sb<sa-3) return {type:"hidden_bullish",pricePoints:[a.price,b.price],oscillator:[round(sa,1),round(sb,1)]};
    if(kind==="high" && b.price<a.price && sb>sa+3) return {type:"hidden_bearish",pricePoints:[a.price,b.price],oscillator:[round(sa,1),round(sb,1)]};
    return null;
  };
  return check(ps.lows,"low") || check(ps.highs,"high");
}
function smt(gold,silver) {
  if(!Array.isArray(silver)||silver.length<20||gold.length<20) return {status:"недостаточно данных"};
  const g=gold.slice(-11,-1), s=silver.slice(-11,-1), gl=gold.at(-1), sl=silver.at(-1);
  const gHigh=Math.max(...g.map(x=>n(x.high))), sHigh=Math.max(...s.map(x=>n(x.high)));
  const gLow=Math.min(...g.map(x=>n(x.low))), sLow=Math.min(...s.map(x=>n(x.low)));
  const goldHH=n(gl.high)>gHigh, silverHH=n(sl.high)>sHigh, goldLL=n(gl.low)<gLow, silverLL=n(sl.low)<sLow;
  if(goldLL&&!silverLL) return {status:"bullish_smt",label:"Бычья SMT: XAUUSD обновил минимум, XAGUSD — нет"};
  if(goldHH&&!silverHH) return {status:"bearish_smt",label:"Медвежья SMT: XAUUSD обновил максимум, XAGUSD — нет"};
  if(silverLL&&!goldLL) return {status:"silver_only_low",label:"Серебро обновило минимум без подтверждения золотом"};
  if(silverHH&&!goldHH) return {status:"silver_only_high",label:"Серебро обновило максимум без подтверждения золотом"};
  return {status:"none",label:"SMT не обнаружена"};
}
function analyze(payload) {
  const bars=(Array.isArray(payload.gold)?payload.gold:[]).filter(valid);
  const silver=(Array.isArray(payload.silver)?payload.silver:[]).filter(valid);
  if(bars.length<25) return {timeframe:payload.timeframe,status:"недостаточно данных",bars:bars.length};
  const last=bars.at(-1), prev=bars.at(-2), ps=pivots(bars), stoch=stochasticSeries(bars), atrs=atrSeries(bars), atr=mean(atrs.slice(-14));
  const atrBase=mean(atrs.slice(-42,-14)), atrRatio=atrBase?atr/atrBase:null, adx=adxValue(bars);
  const recent=bars.slice(-20), prior=bars.slice(-21,-1);
  const rangeHigh=Math.max(...prior.map(x=>n(x.high))), rangeLow=Math.min(...prior.map(x=>n(x.low)));
  const candleRange=n(last.high)-n(last.low), avgCandle=mean(recent.map(x=>n(x.high)-n(x.low)));
  const compression=atrRatio!==null&&atrRatio<0.82&&adx!==null&&adx<20&&candleRange<avgCandle*1.25;
  const breakoutUp=n(last.close)>rangeHigh&&n(prev.close)<=rangeHigh;
  const breakoutDown=n(last.close)<rangeLow&&n(prev.close)>=rangeLow;
  const recentHighs=ps.highs.slice(-2), recentLows=ps.lows.slice(-2);
  let trend="не определён";
  if(recentHighs.length===2&&recentLows.length===2){
    if(recentHighs[1].price>recentHighs[0].price&&recentLows[1].price>recentLows[0].price) trend="восходящий";
    else if(recentHighs[1].price<recentHighs[0].price&&recentLows[1].price<recentLows[0].price) trend="нисходящий";
    else trend="боковой";
  }
  const sweepHigh=ps.highs.length&&n(last.high)>ps.highs.at(-1).price&&n(last.close)<ps.highs.at(-1).price;
  const sweepLow=ps.lows.length&&n(last.low)<ps.lows.at(-1).price&&n(last.close)>ps.lows.at(-1).price;
  const structure=breakoutUp?"BOS вверх":breakoutDown?"BOS вниз":trend;
  const regime=breakoutUp?"подтверждение выхода вверх":breakoutDown?"подтверждение выхода вниз":compression?"сжатие / консолидация":adx!==null&&adx>25&&trend!=="боковой"?"трендовое движение":"переходное состояние";
  const scalping= compression||(!breakoutUp&&!breakoutDown&&trend==="боковой")?"осторожно: диапазон/сжатие":adx!==null&&adx>20&&(breakoutUp||breakoutDown)?"есть импульс, не ловить разворот":"ожидать подтверждение";
  const smtResult=smt(bars,silver);
  const stochDiv=divergence(bars,stoch,ps);
  const levels={resistance:ps.highs.slice(-4).map(x=>round(x.price)),support:ps.lows.slice(-4).map(x=>round(x.price))};
  const dayBars=bars.slice(-Math.min(24,bars.length));
  const dayRange=Math.max(...dayBars.map(x=>n(x.high)))-Math.min(...dayBars.map(x=>n(x.low)));
  const dayWindow=bars.slice(-24);
  const dayWindows=[];
  for(let end=bars.length-48;end>=24;end-=24){
    const w=bars.slice(end-24,end);
    if(w.length===24) dayWindows.push(Math.max(...w.map(x=>n(x.high)))-Math.min(...w.map(x=>n(x.low))));
  }
  const baselineDayRange=mean(dayWindows);
  const dayExpansion=baselineDayRange>0?dayRange/baselineDayRange:null;
  const dayCloseLocation=dayRange>0?(n(last.close)-Math.min(...dayBars.map(x=>n(x.low))))/dayRange:0.5;
  const dayRegime=dayExpansion!==null&&dayExpansion>1.3&&adx>25&&(dayCloseLocation>0.8||dayCloseLocation<0.2)
    ? "трендовый день / сильное направленное закрытие"
    : dayExpansion!==null&&dayExpansion<0.75&&adx<20
      ? "день консолидации"
      : compression ? "сжатие — ждём выхода, направление неизвестно"
      : dayExpansion!==null&&dayExpansion>1.3 ? "расширение диапазона — проверяем импульс"
      : "переходный / смешанный день";
  const fvg=[];
  if(bars.length>=3){for(let i=Math.max(2,bars.length-8);i<bars.length;i++){if(n(bars[i].low)>n(bars[i-2].high))fvg.push({type:"bullish",low:round(n(bars[i-2].high)),high:round(n(bars[i].low))});if(n(bars[i].high)<n(bars[i-2].low))fvg.push({type:"bearish",low:round(n(bars[i].high)),high:round(n(bars[i-2].low))});}}
  return {timeframe:payload.timeframe,price:round(n(last.close)),barTime:last.time,bars:bars.length,trend,structure,regime,dayRegime,dayRange:round(dayRange),baselineDayRange:round(baselineDayRange),dayExpansion:round(dayExpansion,2),scalping,volatility:{atr:round(atr),atrVsBaseline:round(atrRatio,2),adx:round(adx,1),candleRange:round(candleRange),state:compression?"снижается / сжатие":atrRatio>1.2?"расширяется":"обычная"},consolidation:{active:compression||trend==="боковой",rangeHigh:round(rangeHigh),rangeLow:round(rangeLow),range:round(rangeHigh-rangeLow),breakout:breakoutUp?"up":breakoutDown?"down":null},liquidity:{sweepHigh:!!sweepHigh,sweepLow:!!sweepLow},stochastic:{k:round(stoch.at(-1),1),d:round(mean(stoch.slice(-3)),1),divergence:stochDiv},smt:smtResult,levels,fvg,updatedAt:new Date().toISOString()};
}
export { analyze };
