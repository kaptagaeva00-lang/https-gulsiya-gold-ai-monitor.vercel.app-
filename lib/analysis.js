const avg = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
const round = (n,d=2) => Number.isFinite(n) ? +n.toFixed(d) : null;
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));

function atr(bars, period=14) {
  const tr=bars.slice(1).map((b,i)=>Math.max(+b.high- +b.low,Math.abs(+b.high- +bars[i].close),Math.abs(+b.low- +bars[i].close)));
  return avg(tr.slice(-period));
}
function atrProfile(bars,currentAtr){
  if(!Array.isArray(bars)||bars.length<30||!Number.isFinite(currentAtr))return {label:"недостаточно данных",percentile:null};
  const samples=[];
  for(let end=15;end<=bars.length;end++){
    const value=atr(bars.slice(end-15,end),14);
    if(Number.isFinite(value)&&value>0)samples.push(value);
  }
  if(samples.length<10)return {label:"недостаточно данных",percentile:null};
  const reference=samples.slice(0,-1);
  const below=reference.filter(x=>x<=currentAtr).length;
  const percentile=Math.round(100*below/reference.length);
  const label=percentile<=25?"низкая":percentile>=75?"высокая":"обычная";
  return {label,percentile};
}
function stochastic(bars, kPeriod=5, dPeriod=3, slowing=3) {
  if (bars.length < kPeriod + slowing + dPeriod) return null;
  const raw=[];
  for(let i=0;i<bars.length;i++){
    if(i+1<kPeriod){raw.push(null);continue;}
    const w=bars.slice(i-kPeriod+1,i+1);
    const hi=Math.max(...w.map(x=>+x.high)),lo=Math.min(...w.map(x=>+x.low));
    raw.push(hi===lo?50:100*(+bars[i].close-lo)/(hi-lo));
  }
  const k=raw.map((_,i)=>{
    const w=raw.slice(i-slowing+1,i+1);
    return w.length===slowing&&w.every(Number.isFinite)?avg(w):null;
  });
  const d=k.map((_,i)=>{
    const w=k.slice(i-dPeriod+1,i+1);
    return w.length===dPeriod&&w.every(Number.isFinite)?avg(w):null;
  });
  return {k:round(k.at(-1),1),d:round(d.at(-1),1),settings:"5,3,3",seriesK:k,seriesD:d};
}
function ema(values,period){
  if(values.length<period)return null;
  const k=2/(period+1);let e=avg(values.slice(0,period));
  for(let i=period;i<values.length;i++)e=values[i]*k+e*(1-k);
  return e;
}
function pivots(bars,n=2){
  const highs=[],lows=[];
  for(let i=n;i<bars.length-n;i++){
    const h=+bars[i].high,l=+bars[i].low;
    if(bars.slice(i-n,i+n+1).every((b,j)=>j===n||h>+b.high))highs.push({i,price:h,time:bars[i].time});
    if(bars.slice(i-n,i+n+1).every((b,j)=>j===n||l<+b.low))lows.push({i,price:l,time:bars[i].time});
  }
  return {highs,lows};
}

function adx(bars, period=14){
  if(bars.length<period*2+1)return null;
  const trs=[],plusDM=[],minusDM=[];
  for(let i=1;i<bars.length;i++){
    const up=+bars[i].high- +bars[i-1].high;
    const down=+bars[i-1].low- +bars[i].low;
    plusDM.push(up>down&&up>0?up:0);
    minusDM.push(down>up&&down>0?down:0);
    trs.push(Math.max(+bars[i].high- +bars[i].low,Math.abs(+bars[i].high- +bars[i-1].close),Math.abs(+bars[i].low- +bars[i-1].close)));
  }
  const smooth=(arr)=>{let v=arr.slice(0,period).reduce((a,b)=>a+b,0);const out=[v];for(let i=period;i<arr.length;i++){v=v-v/period+arr[i];out.push(v)}return out};
  const tr=smooth(trs),p=smooth(plusDM),m=smooth(minusDM),dx=[];
  for(let i=0;i<Math.min(tr.length,p.length,m.length);i++){const pdi=tr[i]?100*p[i]/tr[i]:0,mdi=tr[i]?100*m[i]/tr[i]:0;dx.push(pdi+mdi?100*Math.abs(pdi-mdi)/(pdi+mdi):0)}
  if(dx.length<period)return null;
  let value=avg(dx.slice(0,period));for(let i=period;i<dx.length;i++)value=(value*(period-1)+dx[i])/period;
  const lastTr=tr.at(-1)||1,pdi=100*(p.at(-1)||0)/lastTr,mdi=100*(m.at(-1)||0)/lastTr;
  return {value:round(value,1),plusDI:round(pdi,1),minusDI:round(mdi,1),strength:value<20?"слабый":value<25?"формируется":value<40?"средний":"сильный",direction:pdi>mdi?"вверх":mdi>pdi?"вниз":"нейтральное"};
}
function levelMap(bars, atrValue){
  const p=pivots(bars,2),last=+bars.at(-1).close,width=Math.max((atrValue||0)*0.12,0.01);
  const collect=(items,kind)=>items.slice(-6).map(x=>({timeframe:null,type:kind,price:round(x.price,3),low:round(x.price-width,3),high:round(x.price+width,3),distance:round(x.price-last,3),tested:false}));
  return [...collect(p.highs.filter(x=>x.price>last),"сопротивление"),...collect(p.lows.filter(x=>x.price<last),"поддержка")].sort((a,b)=>Math.abs(a.distance)-Math.abs(b.distance));
}
function assessClosedCandle(bars, levels){
  if(bars.length<3)return null;
  const c=bars.at(-2),prev=bars.at(-3),bodyLow=Math.min(+c.open,+c.close),bodyHigh=Math.max(+c.open,+c.close);
  const hits=levels.filter(z=>+c.high>=z.low&&+c.low<=z.high);
  return {time:c.time,open:+c.open,high:+c.high,low:+c.low,close:+c.close,events:hits.map(z=>{
    const above=+c.close>z.high,below=+c.close<z.low,wickAbove=+c.high>z.high&&bodyHigh<=z.high,wickBelow=+c.low<z.low&&bodyLow>=z.low;
    return {...z,event:above?"закрытие выше зоны":below?"закрытие ниже зоны":wickAbove?"прокол фитилём сверху с возвратом":wickBelow?"прокол фитилём снизу с возвратом":"тест зоны"};
  })};
}

function divergence(bars, kPeriod=5, dPeriod=3, slowing=3){
  // Confirmed pivots only: two closed bars on each side, and never use the live bar.
  const closed=bars.slice(0,-1);
  if(closed.length<kPeriod+slowing+dPeriod+14)return "недостаточно истории";
  const st=stochastic(closed,kPeriod,dPeriod,slowing);
  if(!st?.seriesK)return "недостаточно истории";
  const osc=st.seriesK;
  const pricePivots=pivots(closed,2);
  const oscHighs=[],oscLows=[];
  for(let i=2;i<osc.length-2;i++){
    const w=osc.slice(i-2,i+3);
    if(!w.every(Number.isFinite))continue;
    if(osc[i]>Math.max(...w.filter((_,j)=>j!==2)))oscHighs.push({i,value:osc[i]});
    if(osc[i]<Math.min(...w.filter((_,j)=>j!==2)))oscLows.push({i,value:osc[i]});
  }
  // Pair each consecutive price swing with its nearest oscillator swing.
  // A pair is valid only when the extrema are time-aligned (within 2 bars).
  const pair=(prices,oscillators)=>{
    const out=[];
    for(const p of prices){
      const candidates=oscillators.filter(o=>Math.abs(o.i-p.i)<=2&&!out.some(x=>x.osc?.i===o.i));
      if(!candidates.length){out.push({price:p,osc:null});continue;}
      candidates.sort((a,b)=>Math.abs(a.i-p.i)-Math.abs(b.i-p.i));
      out.push({price:p,osc:candidates[0]});
    }
    return out;
  };
  const highs=pair(pricePivots.highs,oscHighs),lows=pair(pricePivots.lows,oscLows);
  // Only the last two consecutive price pivots are compared; never skip a missing match.
  if(highs.length>=2){
    const [a,b]=highs.slice(-2);
    const confirm=closed[b.price.i+1];
    if(a.osc&&b.osc&&confirm&&b.osc.i>a.osc.i&&
       b.price.price>a.price.price&&b.osc.value<a.osc.value&&
       +confirm.close<+confirm.open)return "медвежья";
  }
  if(lows.length>=2){
    const [a,b]=lows.slice(-2);
    const confirm=closed[b.price.i+1];
    if(a.osc&&b.osc&&confirm&&b.osc.i>a.osc.i&&
       b.price.price<a.price.price&&b.osc.value>a.osc.value&&
       +confirm.close>+confirm.open)return "бычья";
  }
  return "нет подтверждённой";
}
function detectLiquiditySweep(bars){
  if(bars.length<25)return {label:"недостаточно истории",direction:null};
  const c=bars.at(-2),prior=bars.slice(-22,-2);
  const priorHigh=Math.max(...prior.map(x=>+x.high)),priorLow=Math.min(...prior.map(x=>+x.low));
  if(+c.high>priorHigh&&+c.close<priorHigh)return {label:"возможный sweep верхней ликвидности: максимум проколот, закрытие вернулось внутрь",direction:"верх"};
  if(+c.low<priorLow&&+c.close>priorLow)return {label:"возможный sweep нижней ликвидности: минимум проколот, закрытие вернулось внутрь",direction:"низ"};
  return {label:"не обнаружено на последней закрытой свече",direction:null};
}
function scalpGuidance(mode,sweep,trend,volatility){
  if(sweep?.direction)return "Возможное снятие ликвидности ("+sweep.direction+"). Не считать разворот подтверждённым; ждать CHOCH/BOS и ретест.";
  if(mode==="Импульс")return "Импульсный рынок: не догонять свечу и не торговать против импульса. Ждать откат/ретест и подтверждение.";
  if(mode==="Затухание волатильности")return "Сжатие: вероятен баланс/подготовка выхода. Не входить в середине сжатия; ждать закрепления за границей и ретеста.";
  if(mode==="Консолидация")return "Диапазон: работать от подтверждённых границ к противоположной стороне; избегать входов в середине диапазона.";
  if(mode==="Тренд вверх"||mode==="Тренд вниз")return "Трендовый режим: приоритет по направлению тренда на откатах; контртрендовые входы требуют отдельного подтверждения.";
  return "Режим неясен: снизить активность и дождаться ясной структуры и реакции от уровня.";
}
function structure(bars){
  const p=pivots(bars,2),h=p.highs.slice(-2),l=p.lows.slice(-2);
  if(h.length<2||l.length<2)return {trend:"не определён",label:"недостаточно swing-точек",bos:"нет"};
  const up=h[1].price>h[0].price&&l[1].price>l[0].price;
  const down=h[1].price<h[0].price&&l[1].price<l[0].price;
  const last=bars.at(-1),prev=bars.at(-2);
  const bosUp=+last.close>h[1].price&&+prev.close<=h[1].price;
  const bosDown=+last.close<l[1].price&&+prev.close>=l[1].price;
  const trend=up?"бычья":down?"медвежья":"боковая/переходная";
  const lastClose=+last.close;
  const choch=trend==="бычья"&&lastClose<l[1].price?"вниз":trend==="медвежья"&&lastClose>h[1].price?"вверх":"нет";
  const internal=bars.slice(-12,-2);
  const idm=internal.length?round(trend==="медвежья"?Math.max(...internal.map(x=>+x.high)):Math.min(...internal.map(x=>+x.low)),3):null;
  return {trend,label:bosUp?"BOS вверх":bosDown?"BOS вниз":trend,bos:bosUp?"вверх":bosDown?"вниз":"нет",choch:choch==="нет"?"нет":choch==="вверх"?"CHoCH вверх":"CHoCH вниз",hh:round(h[1].price,3),previousHH:round(h[0].price,3),hl:round(l[1].price,3),previousHL:round(l[0].price,3),lh:down?round(h[1].price,3):null,ll:down?round(l[1].price,3):null,swingHigh:round(h[1].price,3),swingLow:round(l[1].price,3),idm};
}
function liquidityLevels(bars){
  const p=pivots(bars,2),last=+bars.at(-1).close;
  const above=p.highs.filter(x=>x.price>last).slice(-5).map(x=>round(x.price,3));
  const below=p.lows.filter(x=>x.price<last).slice(-5).map(x=>round(x.price,3));
  return {above,below,source:"swing highs/lows proxy; not observed broker stop orders"};
}
function oteZone(bars, swings){
  if(!swings?.swingHigh||!swings?.swingLow)return null;
  const high=Number(swings.swingHigh),low=Number(swings.swingLow),range=high-low;
  if(!(range>0))return null;
  if(swings.trend==="бычья")return {direction:"BUY",low:round(high-range*.79,3),high:round(high-range*.62,3)};
  if(swings.trend==="медвежья")return {direction:"SELL",low:round(low+range*.62,3),high:round(low+range*.79,3)};
  return null;
}
function internalLiquidityState(bars,swings){
  if(!swings?.idm||bars.length<3)return "недостаточно данных";
  const c=bars.at(-2);
  if(swings.trend==="медвежья"&&+c.high>swings.idm&&+c.close<swings.idm)return "Внутренняя ликвидность снята сверху";
  if(swings.trend==="бычья"&&+c.low<swings.idm&&+c.close>swings.idm)return "Внутренняя ликвидность снята снизу";
  return "Внутренняя ликвидность не снята";
}
function analyze(payload, silverPayload=null){
  const bars=Array.isArray(payload.gold)?payload.gold:[];
  const minimumBars=payload.timeframe==="MN1"?12:30;
  if(bars.length<minimumBars)return {timeframe:payload.timeframe,status:"недостаточно данных",bars:bars.length,buy:50,sell:50};
  const last=bars.at(-1),prev=bars.at(-2),closes=bars.map(x=>+x.close),s=structure(bars),a=atr(bars),atrState=atrProfile(bars,a),st=stochastic(bars),adxValue=adx(bars);
  const e20=ema(closes,20),e50=ema(closes,50),atrPct=a/Math.max(+last.close,0.00001)*100;
  const ranges=bars.slice(-20).map(x=>+x.high- +x.low),avgRange=avg(ranges),lastRange=+last.high- +last.low;
  const recentRange=avg(ranges.slice(-3)),baselineRange=avg(ranges.slice(-15,-5));
  const compression=avgRange>0&&lastRange<avgRange*.65&&avg(ranges.slice(-5))<avg(ranges.slice(0,10))*.8;
  const expansion=baselineRange>0&&recentRange>baselineRange*1.35;
  const directionalImpulse=expansion&&lastRange>0&&Math.abs(+last.close- +last.open)/lastRange>=.65;
  const trRecent=atr(bars.slice(-15),14),trPrevious=atr(bars.slice(-29,-14),14);
  const volRatio=trPrevious>0?trRecent/trPrevious:1;
  const volatility=volRatio<.75?"низкая":volRatio>1.25?"высокая":"обычная";
  const marketMode=compression?"Затухание волатильности":directionalImpulse?"Импульс":s.trend==="бычья"?"Тренд вверх":s.trend==="медвежья"?"Тренд вниз":s.trend==="боковая/переходная"?"Консолидация":"Неопределённость";
  const stDiv=divergence(bars,5,3,3);
  const liquiditySweep=detectLiquiditySweep(bars);
  const scalpPlan=scalpGuidance(marketMode,liquiditySweep,s.trend,volatility);
  const marketPhase=liquiditySweep.direction?"Возможная манипуляция / sweep":compression?"Возможная аккумуляция":expansion&&s.trend!=="боковая/переходная"?"Возможная дистрибуция":"Фаза не определена";
  let buyScore=50;
  if(s.trend==="бычья")buyScore+=18;
  if(s.trend==="медвежья")buyScore-=18;
  if(e20!==null&&e50!==null){if(e20>e50)buyScore+=8;else buyScore-=8;if(+last.close>e20)buyScore+=5;else buyScore-=5;}
  if(s.bos==="вверх")buyScore+=12;if(s.bos==="вниз")buyScore-=12;
  if(st?.k<20&&st.k>st.d)buyScore+=5;if(st?.k>80&&st.k<st.d)buyScore-=5;
  if(stDiv==="бычья")buyScore+=8;if(stDiv==="медвежья")buyScore-=8;
  buyScore=clamp(Math.round(buyScore),5,95);
  const confidence=clamp(Math.round(Math.abs(buyScore-50)*2),0,90);
  const levels=liquidityLevels(bars); const zones=levelMap(bars,a); const candleAssessment=assessClosedCandle(bars,zones); const ote=oteZone(bars,s); const internalLiquidity=internalLiquidityState(bars,s);
  const dayBars=bars.slice(-24);
  const dayHigh=Math.max(...dayBars.map(x=>+x.high));
  const dayLow=Math.min(...dayBars.map(x=>+x.low));
  const dayRange=dayHigh-dayLow;
  const dayRegime=s.trend==="бычья"?"Трендовый вверх":s.trend==="медвежья"?"Трендовый вниз":compression?"Сжатие / баланс":"Диапазон или переход";
  let smt="недостаточно синхронных данных";
  const silverBars=Array.isArray(silverPayload?.silver)?silverPayload.silver:(Array.isArray(payload.silver)?payload.silver:[]);
  if(bars.length>=20&&silverBars.length>=20){
    const g=bars.slice(-10),x=silverBars.slice(-10);
    const gHH=+g.at(-1).high>Math.max(...g.slice(0,-1).map(z=>+z.high));
    const gLL=+g.at(-1).low<Math.min(...g.slice(0,-1).map(z=>+z.low));
    const xHH=+x.at(-1).high>Math.max(...x.slice(0,-1).map(z=>+z.high));
    const xLL=+x.at(-1).low<Math.min(...x.slice(0,-1).map(z=>+z.low));
    if(gLL&&!xLL)smt="SMT на BUY — искать BUY после подтверждения";
    else if(gHH&&!xHH)smt="SMT на SELL — искать SELL после подтверждения";
    else smt="нет подтверждённой SMT";
  }
  return {timeframe:payload.timeframe,status:"ok",price:round(+last.close,3),trend:s.trend,structure:s.label,swings:s,ote,internalLiquidity,atrState:atrState.label,atrCondition:atrState.label,atrPercentile:atrState.percentile,range:{high:round(Math.max(...bars.slice(-20).map(x=>+x.high)),3),low:round(Math.min(...bars.slice(-20).map(x=>+x.low)),3)},dayRegime,dayRange:round(dayRange,3),dayExpansion:round(dayRange/Math.max(a*Math.sqrt(24),0.00001),2),atr:round(a,3),atrPercent:round(atrPct,3),adx:adxValue,trendStrength:adxValue?.strength||"недостаточно данных",trendDirection:adxValue?.direction||"не определено",zones,candleAssessment,volatility,volatilityChange:compression?"затухает":expansion?"расширяется":"стабильна",volatilityRatio:round(volRatio,2),marketMode,marketPhase,stochastic:st,stochasticDivergence:stDiv,liquiditySweep,scalpGuidance:scalpPlan,ema20:round(e20,3),ema50:round(e50,3),smt,levels,probability:{buy:buyScore,sell:100-buyScore,confidence,method:"эвристический технический score, не статистически проверенная вероятность"},bars:bars.length,barTime:last.time,updatedAt:new Date().toISOString()};
}
export { analyze };
