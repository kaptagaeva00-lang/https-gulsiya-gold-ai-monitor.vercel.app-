const avg = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
const round = (n,d=2) => Number.isFinite(n) ? +n.toFixed(d) : null;
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));

function atr(bars, period=14) {
  const tr=bars.slice(1).map((b,i)=>Math.max(+b.high- +b.low,Math.abs(+b.high- +bars[i].close),Math.abs(+b.low- +bars[i].close)));
  return avg(tr.slice(-period));
}
function stochastic(bars, kPeriod=10, dPeriod=3, slowing=3) {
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
  return {k:round(k.at(-1),1),d:round(d.at(-1),1),settings:"10,3,3",seriesK:k,seriesD:d};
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
function rsiSeries(bars,period=14){
  if(!Array.isArray(bars)||bars.length<=period)return [];
  const changes=bars.slice(1).map((b,i)=>+b.close- +bars[i].close);
  let gain=avg(changes.slice(0,period).map(x=>Math.max(x,0))),loss=avg(changes.slice(0,period).map(x=>Math.max(-x,0)));
  const out=Array(period).fill(null),value=()=>loss===0?100:100-100/(1+gain/loss);
  out.push(round(value(),1));
  for(let i=period;i<changes.length;i++){gain=(gain*(period-1)+Math.max(changes[i],0))/period;loss=(loss*(period-1)+Math.max(-changes[i],0))/period;out.push(round(value(),1));}
  return out;
}
function rsiDivergence(bars,period=14){
  const closed=bars.some(b=>b?.isOpen===true)?bars.filter(b=>!b.isOpen):bars;
  if(closed.length<period+12)return "недостаточно истории";
  const values=rsiSeries(closed,period),price=pivots(closed,2);
  const pair=(points,isHigh)=>points.map(p=>{
    const candidates=[];
    for(let i=Math.max(0,p.i-2);i<=Math.min(values.length-1,p.i+2);i++){
      if(!Number.isFinite(values[i]))continue;
      const w=values.slice(Math.max(0,i-2),Math.min(values.length,i+3)).filter((_,j)=>Math.max(0,i-2)+j!==i);
      if(w.length&&((isHigh&&values[i]>=Math.max(...w))||(!isHigh&&values[i]<=Math.min(...w))))candidates.push({i,value:values[i]});
    }
    candidates.sort((a,b)=>Math.abs(a.i-p.i)-Math.abs(b.i-p.i));return {price:p,osc:candidates[0]||null};
  });
  const highs=pair(price.highs,true),lows=pair(price.lows,false);
  if(highs.length>=2){const [a,b]=highs.slice(-2),confirm=closed[b.price.i+1];if(a.osc&&b.osc&&confirm&&b.osc.i>a.osc.i&&b.price.price>a.price.price&&b.osc.value<a.osc.value&&+confirm.close<+confirm.open)return "медвежья";}
  if(lows.length>=2){const [a,b]=lows.slice(-2),confirm=closed[b.price.i+1];if(a.osc&&b.osc&&confirm&&b.osc.i>a.osc.i&&b.price.price<a.price.price&&b.osc.value>a.osc.value&&+confirm.close>+confirm.open)return "бычья";}
  return "нет подтверждённой";
}


function directionalPressure(bars,period=14){
  if(!Array.isArray(bars)||bars.length<period+1)return {side:"balanced",label:"Недостаточно данных",strength:"не определён"};
  const w=bars.slice(-period),buyers=w.reduce((sum,x)=>sum+Math.max(+x.close- +x.open,0),0),sellers=w.reduce((sum,x)=>sum+Math.max(+x.open- +x.close,0),0),body=w.reduce((sum,x)=>sum+Math.abs(+x.close- +x.open),0);
  const net=+w.at(-1).close- +w[0].open,range=atr(w,14)||.01,total=buyers+sellers;
  const side=buyers>sellers*1.12?"buyers":sellers>buyers*1.12?"sellers":"balanced";
  const strengthRatio=body/Math.max(range*period,.01),strength=strengthRatio>.48?"сильный":strengthRatio>.25?"средний":"слабый";
  let label=side==="buyers"?"Покупатели преобладают":side==="sellers"?"Продавцы преобладают":"Баланс покупателей и продавцов";
  if(side==="buyers"&&net<range*.15)label="Покупатели активны, но цена не растёт — возможное поглощение";
  if(side==="sellers"&&net>-range*.15)label="Продавцы активны, но цена не падает — возможное поглощение";
  return {side,label,strength,buyPressure:round(total?buyers/total*100:50,0),sellPressure:round(total?sellers/total*100:50,0)};
}
function levelMap(bars, atrValue){
  const p=pivots(bars,2),last=+bars.at(-1).close,width=Math.max((atrValue||0)*0.12,0.01);
  const collect=(items,kind)=>items.slice(-6).map(x=>({timeframe:null,type:kind,price:round(x.price,3),low:round(x.price-width,3),high:round(x.price+width,3),distance:round(x.price-last,3),tested:false}));
  return [...collect(p.highs.filter(x=>x.price>last),"сопротивление"),...collect(p.lows.filter(x=>x.price<last),"поддержка")].sort((a,b)=>Math.abs(a.distance)-Math.abs(b.distance));
}
function assessClosedCandle(bars, levels){
  if(bars.length<3)return null;
  const c=bars.at(-1),prev=bars.at(-2),bodyLow=Math.min(+c.open,+c.close),bodyHigh=Math.max(+c.open,+c.close);
  const hits=levels.filter(z=>+c.high>=z.low&&+c.low<=z.high);
  return {time:c.time,open:+c.open,high:+c.high,low:+c.low,close:+c.close,events:hits.map(z=>{
    const above=+c.close>z.high,below=+c.close<z.low,wickAbove=+c.high>z.high&&bodyHigh<=z.high,wickBelow=+c.low<z.low&&bodyLow>=z.low;
    return {...z,event:above?"закрытие выше зоны":below?"закрытие ниже зоны":wickAbove?"прокол фитилём сверху с возвратом":wickBelow?"прокол фитилём снизу с возвратом":"тест зоны"};
  })};
}

function divergence(bars, kPeriod=10, dPeriod=3, slowing=3){
  // MT5 sends closed candles only. A one-bar right pivot confirms the swing
  // and is also the first candle that can confirm its direction.
  if(bars.length<kPeriod+slowing+dPeriod+12)return "недостаточно истории";
  const st=stochastic(bars,kPeriod,dPeriod,slowing);
  if(!st?.seriesK)return "недостаточно истории";
  const osc=st.seriesK;
  const pricePivots=pivots(bars,1);
  const oscHighs=[],oscLows=[];
  for(let i=1;i<osc.length-1;i++){
    const prev=osc[i-1],value=osc[i],next=osc[i+1];
    if(![prev,value,next].every(Number.isFinite))continue;
    if(value>prev&&value>next)oscHighs.push({i,value});
    if(value<prev&&value<next)oscLows.push({i,value});
  }
  // Match each consecutive price pivot to its nearest oscillator pivot.
  // The two selected oscillator pivots must themselves be adjacent: no
  // intervening Stochastic peak/trough may be skipped.
  const pair=(prices,oscillators)=>{
    const out=[];
    for(const price of prices){
      const candidates=oscillators.filter(o=>Math.abs(o.i-price.i)<=2&&!out.some(x=>x.osc?.i===o.i));
      candidates.sort((a,b)=>Math.abs(a.i-price.i)-Math.abs(b.i-price.i));
      out.push({price,osc:candidates[0]||null});
    }
    return out;
  };
  const highs=pair(pricePivots.highs,oscHighs),lows=pair(pricePivots.lows,oscLows);
  const isAdjacentOscillatorPair=(a,b,all)=>{
    if(!a?.osc||!b?.osc||b.osc.i<=a.osc.i)return false;
    const ia=all.findIndex(x=>x.i===a.osc.i),ib=all.findIndex(x=>x.i===b.osc.i);
    return ia>=0&&ib===ia+1;
  };
  if(highs.length>=2){
    const [a,b]=highs.slice(-2);
    const confirmation=bars[b.price.i+1];
    if(a.osc&&b.osc&&confirmation&&isAdjacentOscillatorPair(a,b,oscHighs)&&
       b.price.price>a.price.price&&b.osc.value<a.osc.value&&
       +confirmation.close<+confirmation.open)return "медвежья";
  }
  if(lows.length>=2){
    const [a,b]=lows.slice(-2);
    const confirmation=bars[b.price.i+1];
    if(a.osc&&b.osc&&confirmation&&isAdjacentOscillatorPair(a,b,oscLows)&&
       b.price.price<a.price.price&&b.osc.value>a.osc.value&&
       +confirmation.close>+confirmation.open)return "бычья";
  }
  return "нет подтверждённой";
}
function detectLiquiditySweep(bars){
  const closed=bars.some(b=>Object.prototype.hasOwnProperty.call(b||{},"isOpen"))?bars.filter(b=>b?.isOpen===false):bars;
  if(closed.length<25)return {label:"недостаточно истории",direction:null};
  for(let i=closed.length-1,age=0;i>=Math.max(20,closed.length-3);i--,age++){
    const c=closed[i],prior=closed.slice(Math.max(0,i-20),i);if(prior.length<20)continue;
    const priorHigh=Math.max(...prior.map(x=>+x.high)),priorLow=Math.min(...prior.map(x=>+x.low));
    if(+c.high>priorHigh&&+c.close<priorHigh)return {label:"sweep верхней ликвидности · возврат внутрь",direction:"верх",ageBars:age,level:round(priorHigh,3),barTime:c.time};
    if(+c.low<priorLow&&+c.close>priorLow)return {label:"sweep нижней ликвидности · возврат внутрь",direction:"низ",ageBars:age,level:round(priorLow,3),barTime:c.time};
  }
  return {label:"не обнаружено в последних 3 закрытых свечах",direction:null};
}
function scalpGuidance(mode,sweep,trend,volatility){
  if(sweep?.direction)return "Возможное снятие ликвидности ("+sweep.direction+"). Не считать разворот подтверждённым; ждать CHOCH/BOS и ретест.";
  if(mode==="Импульс")return "Импульсный рынок: не догонять свечу и не торговать против импульса. Ждать откат/ретест и подтверждение.";
  if(mode==="Затухание импульса")return "Сжатие: вероятен баланс/подготовка выхода. Не входить в середине сжатия; ждать закрепления за границей и ретеста.";
  if(mode==="Консолидация")return "Диапазон: работать от подтверждённых границ к противоположной стороне; избегать входов в середине диапазона.";
  if(mode==="Тренд вверх"||mode==="Тренд вниз")return "Трендовый режим: приоритет по направлению тренда на откатах; контртрендовые входы требуют отдельного подтверждения.";
  return "Режим неясен: снизить активность и дождаться ясной структуры и реакции от уровня.";
}
function structure(bars){
  const p=pivots(bars,2),h=p.highs.slice(-2),l=p.lows.slice(-2);
  if(h.length<2||l.length<2)return {trend:"не определён",label:"недостаточно swing-точек",bos:"нет",choch:"нет",swingHigh:null,swingLow:null,idm:null,idmHigh:null,idmLow:null,protectedHigh:null,protectedLow:null};
  const up=h[1].price>h[0].price&&l[1].price>l[0].price;
  const down=h[1].price<h[0].price&&l[1].price<l[0].price;
  const trend=up?"бычья":down?"медвежья":"боковая/переходная";
  const closed=bars.some(b=>b?.isOpen===true)?bars.filter(b=>!b.isOpen):bars;
  const last=closed.at(-1),prev=closed.at(-2)||last;
  const bosUp=trend==="бычья"&&+last.close>h[1].price&&+prev.close<=h[1].price;
  const bosDown=trend==="медвежья"&&+last.close<l[1].price&&+prev.close>=l[1].price;
  const chochUp=trend==="медвежья"&&+last.close>h[1].price;
  const chochDown=trend==="бычья"&&+last.close<l[1].price;
  const internal=pivots(bars,1);
  const protectedLow=l[1],protectedHigh=h[1];
  const internalLow=trend==="бычья"?internal.lows.filter(x=>x.i>protectedLow.i&&x.i<h[1].i&&x.price>protectedLow.price).at(-1):null;
  const internalHigh=trend==="медвежья"?internal.highs.filter(x=>x.i>protectedHigh.i&&x.i<l[1].i&&x.price<protectedHigh.price).at(-1):null;
  const idmLow=internalLow?.price??null,idmHigh=internalHigh?.price??null;
  const idm=trend==="бычья"?idmLow:trend==="медвежья"?idmHigh:null;
  return {trend,label:bosUp?"BOS вверх":bosDown?"BOS вниз":chochUp?"CHoCH вверх":chochDown?"CHoCH вниз":trend,bos:bosUp?"вверх":bosDown?"вниз":"нет",choch:chochUp?"CHoCH вверх":chochDown?"CHoCH вниз":"нет подтверждённого CHoCH",hh:round(h[1].price,3),previousHH:round(h[0].price,3),hl:round(l[1].price,3),previousHL:round(l[0].price,3),lh:trend==="медвежья"?round(h[1].price,3):null,ll:trend==="медвежья"?round(l[1].price,3):null,swingHigh:round(h[1].price,3),swingLow:round(l[1].price,3),protectedHigh:round(protectedHigh.price,3),protectedLow:round(protectedLow.price,3),idm,idmHigh:round(idmHigh,3),idmLow:round(idmLow,3),idmType:idmLow!=null?"SSL":idmHigh!=null?"BSL":null,highSequence:h[1].price>h[0].price?"HH":"LH",lowSequence:l[1].price>l[0].price?"HL":"LL"};
}
function oteZone(bars,swings){
  if(!swings?.swingHigh||!swings?.swingLow)return null;
  const high=Number(swings.swingHigh),low=Number(swings.swingLow),range=high-low;
  if(!(range>0))return null;
  const direction=swings.trend==="бычья"?"BUY":swings.trend==="медвежья"?"SELL":null;
  if(!direction)return null;
  const zoneLow=direction==="BUY"?high-range*.79:low+range*.62;
  const zoneHigh=direction==="BUY"?high-range*.62:low+range*.79;
  const closed=bars.some(b=>b?.isOpen===true)?bars.filter(b=>!b.isOpen):bars,recent=closed.slice(-80);
  let touchCount=0,inside=false;
  for(const bar of recent){const touches=+bar.low<=zoneHigh&&+bar.high>=zoneLow;if(touches&&!inside)touchCount+=1;inside=touches;}
  const last=recent.at(-1),currentlyInside=!!last&&+last.low<=zoneHigh&&+last.high>=zoneLow;
  const completedTouches=Math.max(0,touchCount-(currentlyInside?1:0));
  let testLabel=null;
  if(currentlyInside&&touchCount>=2)testLabel=touchCount===2?"Второе касание":`Касание №${touchCount}`;
  else if(completedTouches>=1)testLabel=completedTouches===1?"Протестировано":`Протестировано · ${completedTouches} касания`;
  const levels=liquidityLevels(closed),current=Number(closed.at(-1)?.close);
  const candidates=direction==="BUY"?(levels.above||[]).filter(x=>Number(x)>current).sort((a,b)=>a-b):(levels.below||[]).filter(x=>Number(x)<current).sort((a,b)=>b-a);
  return {direction,low:round(zoneLow,3),high:round(zoneHigh,3),touchCount,testLabel,target:candidates[0]??null};
}
function liquidityLevels(bars,atrValue=0){
  const p=pivots(bars,2),last=+bars.at(-1).close,tolerance=Math.max((atrValue||0)*.12,.03);
  const cluster=items=>{const out=[];for(const point of items.slice(-14)){const found=out.find(x=>Math.abs(x.price-point.price)<=tolerance);if(found){found.price=(found.price*found.touches+point.price)/(found.touches+1);found.touches++;}else out.push({price:point.price,touches:1});}return out.filter(x=>x.touches>=2).map(x=>({price:round(x.price,3),touches:x.touches}));};
  const above=p.highs.filter(x=>x.price>last).slice(-5).map(x=>round(x.price,3));
  const below=p.lows.filter(x=>x.price<last).slice(-5).map(x=>round(x.price,3));
  return {above,below,equalHighs:cluster(p.highs),equalLows:cluster(p.lows),source:"swing highs/lows and equal levels; not observed broker stop orders"};
}
function internalLiquidityState(bars,swings){
  const level=swings?.trend==="бычья"?Number(swings.idmLow??swings.idm):swings?.trend==="медвежья"?Number(swings.idmHigh??swings.idm):NaN;
  if(!Number.isFinite(level)||bars.length<2)return "IDM не определён";
  const closed=bars.some(b=>b?.isOpen===true)?bars.filter(b=>!b.isOpen):bars;
  const c=closed.at(-1);
  if(!c)return "недостаточно данных";
  if(swings.trend==="бычья"){
    if(+c.low<level&&+c.close>level)return "IDM / SSL снята снизу с возвратом";
    if(+c.close<level)return "IDM пробит закрытием вниз — бычий сценарий под вопросом";
  }
  if(swings.trend==="медвежья"){
    if(+c.high>level&&+c.close<level)return "IDM / BSL снята сверху с возвратом";
    if(+c.close>level)return "IDM пробит закрытием вверх — медвежий сценарий под вопросом";
  }
  return "IDM не снят";
}
// Do not infer Doji levels from a guessed body-size threshold or candle midpoint.
// The exact user-approved Doji formula has not been recovered yet.
function williamsRValues(bars,period=14){
 const out=[];
 for(let i=0;i<bars.length;i++){
  if(i<period-1){out.push(null);continue;}
  const window=bars.slice(i-period+1,i+1),high=Math.max(...window.map(x=>Number(x.high))),low=Math.min(...window.map(x=>Number(x.low)));
  out.push(high>low?-100*(high-Number(bars[i].close))/(high-low):-50);
 }
 return out;
}
function williamsRDivergence(bars,period=14,radius=2){
 if(bars.length<period+radius*2+12)return "недостаточно истории";
 const osc=williamsRValues(bars,period),pricePivots=pivots(bars,radius),oscHighs=[],oscLows=[];
 for(let i=radius;i<osc.length-radius;i++){
  const window=osc.slice(i-radius,i+radius+1);if(!window.every(Number.isFinite))continue;
  const rest=window.filter((_,j)=>j!==radius);
  if(osc[i]>Math.max(...rest))oscHighs.push({i,value:osc[i]});
  if(osc[i]<Math.min(...rest))oscLows.push({i,value:osc[i]});
 }
 const pair=(prices,oscillators)=>prices.map(p=>{const choices=oscillators.filter(o=>Math.abs(o.i-p.i)<=2);choices.sort((a,b)=>Math.abs(a.i-p.i)-Math.abs(b.i-p.i));return {price:p,osc:choices[0]||null};});
 const highs=pair(pricePivots.highs,oscHighs),lows=pair(pricePivots.lows,oscLows);
 const adjacent=(a,b,all)=>{if(!a?.osc||!b?.osc||b.osc.i<=a.osc.i)return false;const x=all.findIndex(v=>v.i===a.osc.i),y=all.findIndex(v=>v.i===b.osc.i);return x>=0&&y===x+1;};
 if(highs.length>=2){const [a,b]=highs.slice(-2),confirm=bars[b.price.i+1];if(a.osc&&b.osc&&confirm&&adjacent(a,b,oscHighs)&&b.price.price>a.price.price&&b.osc.value<a.osc.value&&Number(confirm.close)<Number(confirm.open))return "медвежья";}
 if(lows.length>=2){const [a,b]=lows.slice(-2),confirm=bars[b.price.i+1];if(a.osc&&b.osc&&confirm&&adjacent(a,b,oscLows)&&b.price.price<a.price.price&&b.osc.value>a.osc.value&&Number(confirm.close)>Number(confirm.open))return "бычья";}
 return "нет подтверждённой";
}

function analyze(payload, silverPayload=null){
  const bars=Array.isArray(payload.gold)?payload.gold:[];
  if(bars.length<30)return {timeframe:payload.timeframe,status:"недостаточно данных",bars:bars.length,buy:50,sell:50};
  const last=bars.at(-1),prev=bars.at(-2),closes=bars.map(x=>+x.close),s=structure(bars),a=atr(bars),st=stochastic(bars),pressure=directionalPressure(bars,14),ote=oteZone(bars,s);
  const e20=ema(closes,20),e50=ema(closes,50),atrPct=a/Math.max(+last.close,0.00001)*100;
  const ranges=bars.slice(-20).map(x=>+x.high- +x.low),avgRange=avg(ranges),lastRange=+last.high- +last.low;
  const recentRange=avg(ranges.slice(-3)),baselineRange=avg(ranges.slice(-15,-5));
  const compression=avgRange>0&&lastRange<avgRange*.65&&avg(ranges.slice(-5))<avg(ranges.slice(0,10))*.8;
  const bbWidth=values=>{if(values.length<10)return null;const mean=avg(values),variance=avg(values.map(v=>(v-mean)**2));return mean?4*Math.sqrt(variance)/Math.abs(mean):null;};
  const bbNow=bbWidth(closes.slice(-20)),bbBefore=bbWidth(closes.slice(-40,-20));
  const rangeBars=bars.slice(-20),rangeHigh=Math.max(...rangeBars.map(x=>+x.high)),rangeLow=Math.min(...rangeBars.map(x=>+x.low)),rangeTolerance=Math.max(a*.12,.03);
  const upperTouches=rangeBars.filter(x=>+x.high>=rangeHigh-rangeTolerance).length,lowerTouches=rangeBars.filter(x=>+x.low<=rangeLow+rangeTolerance).length;
  const expansion=baselineRange>0&&recentRange>baselineRange*1.35;
  const directionalImpulse=expansion&&lastRange>0&&Math.abs(+last.close- +last.open)/lastRange>=.65;
  const trRecent=atr(bars.slice(-15),14),trPrevious=atr(bars.slice(-29,-14),14);
  const volRatio=trPrevious>0?trRecent/trPrevious:1;
  const volatility=volRatio<.75?"низкая":volRatio>1.25?"высокая":"обычная";
  const atrHistory=bars.slice(-60).map((_,i)=>i>=14?atr(bars.slice(0,i+1),14):null).filter(Number.isFinite);
  const atrRank=atrHistory.length?Math.round(100*atrHistory.filter(v=>v<=a).length/atrHistory.length):null;
  const atrStrength=atrRank===null?"недостаточно данных":atrRank<25?"слабая":atrRank>75?"сильная":"обычная";
  const confirmedRange=atrRank!==null&&atrRank<35&&bbNow!==null&&bbBefore!==null&&bbNow<=bbBefore*.92&&upperTouches>=2&&lowerTouches>=2&&s.bos==="нет"&&!directionalImpulse;
  const rangePosition=rangeHigh>rangeLow?(+last.close-rangeLow)/(rangeHigh-rangeLow):.5;
  const range={high:round(rangeHigh,3),low:round(rangeLow,3),position:round(rangePosition*100,0),location:rangePosition<.25?"нижняя часть диапазона":rangePosition>.75?"верхняя часть диапазона":"середина диапазона",confirmed:confirmedRange,bars:20,width:round(rangeHigh-rangeLow,3),scalpable:rangeHigh-rangeLow>=a*2,touches:{high:upperTouches,low:lowerTouches}};
  const marketMode=confirmedRange?"Консолидация":compression?"Затухание импульса":directionalImpulse?"Усиление импульса":s.trend==="бычья"?"Тренд вверх":s.trend==="медвежья"?"Тренд вниз":s.trend==="боковая/переходная"?"Переход / диапазон":"Неопределённость";
  const stDiv=divergence(bars,10,3,3),rsiDiv=rsiDivergence(bars,14);
  const liquiditySweep=detectLiquiditySweep(bars);
  const phase=liquiditySweep.direction?"Возможная манипуляция — ждать подтверждения":confirmedRange?"Подтверждённая консолидация":compression?(atrRank!==null&&atrRank<35?"Сжатие / ожидание выхода":"Затухание импульса"):(s.trend==="бычья"||s.trend==="медвежья")?"Возможная дистрибуция / направленное движение":"Фаза не определена";
  const scalpPlan=scalpGuidance(marketMode,liquiditySweep,s.trend,volatility);
  let buyScore=50;
  if(s.trend==="бычья")buyScore+=18;
  if(s.trend==="медвежья")buyScore-=18;
  if(e20!==null&&e50!==null){if(e20>e50)buyScore+=8;else buyScore-=8;if(+last.close>e20)buyScore+=5;else buyScore-=5;}
  if(s.bos==="вверх")buyScore+=12;if(s.bos==="вниз")buyScore-=12;
  if(st?.k<20&&st.k>st.d)buyScore+=5;if(st?.k>80&&st.k<st.d)buyScore-=5;
  if(stDiv==="бычья")buyScore+=8;if(stDiv==="медвежья")buyScore-=8;
  buyScore=clamp(Math.round(buyScore),5,95);
  const confidence=clamp(Math.round(Math.abs(buyScore-50)*2),0,90);
  const levels=liquidityLevels(bars,a); const zones=levelMap(bars,a); const candleAssessment=assessClosedCandle(bars,zones); const internalLiquidity=internalLiquidityState(bars,s); const swingMid=s.swingHigh!=null&&s.swingLow!=null?(Number(s.swingHigh)+Number(s.swingLow))/2:null; const premiumDiscount=swingMid!=null?(+last.close>swingMid?"premium":"discount"):null;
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
    const goldLast=g.at(-1),silverLast=x.at(-1);
    const sameClosedCandle=goldLast?.time!=null&&silverLast?.time!=null&&String(goldLast.time)===String(silverLast.time);
    const buyCandle=Number(goldLast?.close)>Number(goldLast?.open);
    const sellCandle=Number(goldLast?.close)<Number(goldLast?.open);
    if(sameClosedCandle&&gLL&&!xLL&&buyCandle)smt="SMT BUY";
    else if(sameClosedCandle&&gHH&&!xHH&&sellCandle)smt="SMT SELL";
    else smt="нет подтверждённой SMT";
  }
  return {timeframe:payload.timeframe,status:"ok",price:round(+last.close,3),trend:s.trend,structure:s.label,swings:s,ote,premiumDiscount,internalLiquidity,dayRegime,dayRange:round(dayRange,3),dayExpansion:round(dayRange/Math.max(a*Math.sqrt(24),0.00001),2),range,phase,atr:round(a,3),atrPercent:round(atrPct,3),atrRank,atrStrength,pressure,trendStrength:pressure.strength,trendDirection:pressure.side,zones,candleAssessment,volatility,volatilityChange:compression?"затухает":expansion?"расширяется":"стабильна",volatilityRatio:round(volRatio,2),marketMode,impulse:{direction:s.trend==="бычья"?"BUY":s.trend==="медвежья"?"SELL":null,state:directionalImpulse?"усиливается":compression?"ослабевает":"без нового импульса"},stochastic:st,stochasticDivergence:stDiv,rsiDivergence:rsiDiv,liquiditySweep,scalpGuidance:scalpPlan,ema20:round(e20,3),ema50:round(e50,3),smt,levels,liquidity:{equalHighs:levels.equalHighs,equalLows:levels.equalLows,externalHigh:s.swingHigh,externalLow:s.swingLow,protectedHigh:s.protectedHigh,protectedLow:s.protectedLow,internalHigh:s.idmHigh,internalLow:s.idmLow,internal:s.idm,sweep:liquiditySweep},probability:{buy:buyScore,sell:100-buyScore,confidence,method:"эвристический технический score"},bars:bars.length,candles:bars.slice(-60),lastClosedCandle:(bars.some(b=>b?.isOpen===true)?bars.filter(b=>!b.isOpen):bars).at(-1)||null,barTime:last.time,updatedAt:new Date().toISOString()};
}
function buildTradeScenario(reports={}){
  const h4=reports.H4,h1=reports.H1,m15=reports.M15,m5=reports.M5,m1=reports.M1;
  const ready=r=>r?.status==="ok"&&r?.feedFresh!==false;
  const buy=ready(h4)&&ready(h1)&&h4.trend==="бычья"&&h1.trend==="бычья",sell=ready(h4)&&ready(h1)&&h4.trend==="медвежья"&&h1.trend==="медвежья";
  const direction=buy?"BUY":sell?"SELL":null,zone=direction?(h4?.ote||h1?.ote):null;
  const price=Number(m1?.price??m5?.price),inZone=Boolean(zone&&Number.isFinite(price)&&price>=Number(zone.low)&&price<=Number(zone.high));
  const locationOK=direction==="BUY"?(h4?.premiumDiscount==="discount"||h1?.premiumDiscount==="discount"):direction==="SELL"?(h4?.premiumDiscount==="premium"||h1?.premiumDiscount==="premium"):false;
  const sweepDirection=m15?.liquiditySweep?.direction,m15Sweep=ready(m15)&&(direction==="BUY"?sweepDirection==="низ":direction==="SELL"?sweepDirection==="верх":false);
  const closedBars=r=>{const bars=Array.isArray(r?.candles)?r.candles:[];return bars.some(x=>Object.prototype.hasOwnProperty.call(x||{},"isOpen"))?bars.filter(x=>x?.isOpen===false):bars;};
  const crossed=(r,dir)=>{const bars=closedBars(r),level=Number(dir==="BUY"?r?.swings?.swingHigh:r?.swings?.swingLow);if(!Number.isFinite(level))return false;const recent=bars.slice(-5);return recent.some((c,i)=>i>0&&(dir==="BUY"?Number(c.close)>level&&Number(recent[i-1].close)<=level:Number(c.close)<level&&Number(recent[i-1].close)>=level));};
  const m5Shift=ready(m5)&&direction?crossed(m5,direction):false,m1Shift=ready(m1)&&direction?crossed(m1,direction):false;
  const m5Impulse=ready(m5)&&closedBars(m5).slice(-3).some(c=>{const range=Number(c.high)-Number(c.low),body=Math.abs(Number(c.close)-Number(c.open));return range>0&&body/range>=.65&&(direction==="BUY"?Number(c.close)>Number(c.open):direction==="SELL"?Number(c.close)<Number(c.open):false);});
  const m1Closed=closedBars(m1),m1Candle=m1Closed.at(-1),m1CandleOK=ready(m1)&&(direction==="BUY"?Number(m1Candle?.close)>Number(m1Candle?.open):direction==="SELL"?Number(m1Candle?.close)<Number(m1Candle?.open):false);
  const m1Doji=m1Closed.slice(-3).some(c=>{const range=Number(c.high)-Number(c.low),body=Math.abs(Number(c.close)-Number(c.open)),close=Number(c.close);return Boolean(zone&&range>0&&body/range<=.25&&close>=Number(zone.low)&&close<=Number(zone.high));});
  const m1Confirmed=m1Shift&&m1CandleOK&&m1Doji,entry=Number(m1Candle?.close),stopLoss=direction==="BUY"?entry-2:direction==="SELL"?entry+2:null;
  const targetLevels=direction==="BUY"?(m15?.levels?.above||[]).map(Number).filter(x=>x>entry).sort((a,b)=>a-b):(m15?.levels?.below||[]).map(Number).filter(x=>x<entry).sort((a,b)=>b-a);
  const tp1=targetLevels[0]??(direction==="BUY"&&Number(h1?.swings?.swingHigh)>entry?Number(h1.swings.swingHigh):direction==="SELL"&&Number(h1?.swings?.swingLow)<entry?Number(h1.swings.swingLow):null);
  const tp2=direction==="BUY"?(Number(h4?.swings?.swingHigh)>entry?Number(h4.swings.swingHigh):null):(direction==="SELL"?(Number(h4?.swings?.swingLow)<entry?Number(h4.swings.swingLow):null):null);
  const validStop=Number.isFinite(stopLoss)&&(direction==="BUY"?stopLoss<entry:stopLoss>entry),validTarget=Number.isFinite(tp1)&&(direction==="BUY"?tp1>entry:tp1<entry),rr=validStop&&validTarget?Math.abs(tp1-entry)/2:null;
  const entryConfirmed=Boolean(direction&&inZone&&locationOK&&m15Sweep&&m5Shift&&m5Impulse&&m1Confirmed&&rr!==null&&rr>=1.2);
  const label=!direction?"Ожидаем согласование H4/H1":!locationOK||!inZone?"Ожидаем Discount/Premium и OTE":!m15Sweep?"Ожидаем sweep M15":!m5Shift||!m5Impulse?"Ожидаем MSS/CHoCH и displacement M5":!m1Doji||!m1Confirmed?"Ожидаем doji в OTE и подтверждение M1":!validStop||!validTarget||rr<1.2?"M1 подтверждён, но SL/TP/RR не прошли проверку":"ВХОД ПОДТВЕРЖДЁН";
  const stages=[{tf:"H4",status:direction?direction+" · "+h4.trend:"нет единого направления"},{tf:"H1",status:!ready(h1)?"нет свежих данных":direction&&h1.trend===h4.trend?"согласован с H4":"не согласован"},{tf:"H4/H1",status:locationOK&&inZone?"цена в OTE":"ожидаем нужную Premium/Discount и OTE"},{tf:"M15",status:!ready(m15)?"нет свежих данных":m15Sweep?(direction==="BUY"?"SSL снята":"BSL снята"):"sweep не подтверждён"},{tf:"M5",status:!ready(m5)?"нет свежих данных":m5Shift&&m5Impulse?"структура + displacement подтверждены":"ожидаем MSS/CHoCH + displacement"},{tf:"M1",status:!ready(m1)?"нет свежих данных":m1Doji&&m1Confirmed?"doji в OTE + структура + свеча подтверждены":"ожидаем doji в OTE и M1 подтверждение"}];
  const key=[direction||"WAIT",locationOK&&inZone?"OTE":"NO_OTE",m15Sweep?"SWEEP":"NO_SWEEP",m5Shift&&m5Impulse?"M5_OK":"M5_WAIT",m1Doji?"DOJI":"NO_DOJI",m1Confirmed?"M1_OK":"M1_WAIT",entryConfirmed?"PLAN_OK":"PLAN_WAIT"].join(":");
  return {direction,label,key,stages,entryConfirmed,entry:entryConfirmed?entry:null,stopLoss:entryConfirmed?round(stopLoss,3):null,tp1:entryConfirmed?round(tp1,3):null,tp2:entryConfirmed&&Number.isFinite(tp2)?round(tp2,3):null,riskReward:entryConfirmed?round(rr,2):null,zone:zone?{low:round(Number(zone.low),3),high:round(Number(zone.high),3),source:h4?.ote?"H4":"H1"}:null};
}
export { analyze, buildTradeScenario };