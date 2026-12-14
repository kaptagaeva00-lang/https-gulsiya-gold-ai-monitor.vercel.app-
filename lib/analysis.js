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
  const previousDx=dx.length>period?avg(dx.slice(-period-1,-1)):value;
  const direction=pdi>mdi?"покупатели":mdi>pdi?"продавцы":"баланс";
  return {value:round(value,1),plusDI:round(pdi,1),minusDI:round(mdi,1),strength:value<20?"слабый":value<25?"формируется":value<40?"сильный":"очень сильный",direction,trendChange:value>previousDx+1?"усиливается":value<previousDx-1?"ослабевает":"стабильный"};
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
  const closed=bars.some(b=>Object.prototype.hasOwnProperty.call(b||{},"isOpen"))?bars.filter(b=>b?.isOpen===false):bars.slice(0,-1);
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
function oteZone(swings){
  if(!swings?.swingHigh||!swings?.swingLow)return null;
  const high=Number(swings.swingHigh),low=Number(swings.swingLow),range=high-low;
  if(!(range>0))return null;
  if(swings.trend==="бычья")return {direction:"BUY",low:round(high-range*.79,3),high:round(high-range*.62,3)};
  if(swings.trend==="медвежья")return {direction:"SELL",low:round(low+range*.62,3),high:round(low+range*.79,3)};
  return null;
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
function additionalLevels(bars,timeframe){
  if(!["MN1","W1","D1","H4","H1"].includes(timeframe))return [];
  return bars.filter(b=>{
    const range=Number(b.high)-Number(b.low),body=Math.abs(Number(b.close)-Number(b.open));
    return range>0&&body/range<=0.10;
  }).map(b=>({price:round((Number(b.open)+Number(b.close))/2,3),time:b.time}));
}

function analyze(payload, silverPayload=null){
  const bars=Array.isArray(payload.gold)?payload.gold:[];
  if(bars.length<30)return {timeframe:payload.timeframe,status:"недостаточно данных",bars:bars.length,buy:50,sell:50};
  const last=bars.at(-1),prev=bars.at(-2),closes=bars.map(x=>+x.close),s=structure(bars),ote=oteZone(s),a=atr(bars),st=stochastic(bars),adxValue=adx(bars);
  const e20=ema(closes,20),e50=ema(closes,50),atrPct=a/Math.max(+last.close,0.00001)*100;
  const ranges=bars.slice(-20).map(x=>+x.high- +x.low),avgRange=avg(ranges),lastRange=+last.high- +last.low;
  const recentRange=avg(ranges.slice(-3)),baselineRange=avg(ranges.slice(-15,-5));
  const compression=avgRange>0&&lastRange<avgRange*.65&&avg(ranges.slice(-5))<avg(ranges.slice(0,10))*.8;
  const bbWidth=values=>{if(values.length<10)return null;const mean=avg(values),variance=avg(values.map(v=>(v-mean)**2));return mean?4*Math.sqrt(variance)/Math.abs(mean):null;};
  const bbNow=bbWidth(closes.slice(-20)),bbBefore=bbWidth(closes.slice(-40,-20));
  const rangeBars=bars.slice(-20),rangeHigh=Math.max(...rangeBars.map(x=>+x.high)),rangeLow=Math.min(...rangeBars.map(x=>+x.low)),rangeTolerance=Math.max(a*.12,.03);
  const upperTouches=rangeBars.filter(x=>+x.high>=rangeHigh-rangeTolerance).length,lowerTouches=rangeBars.filter(x=>+x.low<=rangeLow+rangeTolerance).length;
  const confirmedRange=adxValue?.value<20&&bbNow!==null&&bbBefore!==null&&bbNow<=bbBefore*.92&&upperTouches>=2&&lowerTouches>=2&&s.bos==="нет"&&!directionalImpulse;
  const expansion=baselineRange>0&&recentRange>baselineRange*1.35;
  const directionalImpulse=expansion&&lastRange>0&&Math.abs(+last.close- +last.open)/lastRange>=.65;
  const trRecent=atr(bars.slice(-15),14),trPrevious=atr(bars.slice(-29,-14),14);
  const volRatio=trPrevious>0?trRecent/trPrevious:1;
  const volatility=volRatio<.75?"низкая":volRatio>1.25?"высокая":"обычная";
  const atrHistory=bars.slice(-60).map((_,i)=>i>=14?atr(bars.slice(0,i+1),14):null).filter(Number.isFinite);
  const atrRank=atrHistory.length?Math.round(100*atrHistory.filter(v=>v<=a).length/atrHistory.length):null;
  const atrStrength=atrRank===null?"недостаточно данных":atrRank<25?"слабая":atrRank>75?"сильная":"обычная";
  const rangePosition=rangeHigh>rangeLow?(+last.close-rangeLow)/(rangeHigh-rangeLow):.5;
  const range={high:round(rangeHigh,3),low:round(rangeLow,3),position:round(rangePosition*100,0),location:rangePosition<.25?"нижняя часть диапазона":rangePosition>.75?"верхняя часть диапазона":"середина диапазона",confirmed:confirmedRange,bars:20,touches:{high:upperTouches,low:lowerTouches}};
  const marketMode=confirmedRange?"Консолидация":compression?"Затухание импульса":directionalImpulse?"Усиление импульса":s.trend==="бычья"?"Тренд вверх":s.trend==="медвежья"?"Тренд вниз":s.trend==="боковая/переходная"?"Переход / диапазон":"Неопределённость";
  const stDiv=divergence(bars,10,3,3); const wrDiv=williamsRDivergence(bars,14,1);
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
  const levels=liquidityLevels(bars,a); const zones=levelMap(bars,a); const candleAssessment=assessClosedCandle(bars,zones); const internalLiquidity=internalLiquidityState(bars,s); const extraLevels=additionalLevels(bars,payload.timeframe); const swingMid=s.swingHigh!=null&&s.swingLow!=null?(Number(s.swingHigh)+Number(s.swingLow))/2:null; const premiumDiscount=swingMid!=null?(+last.close>swingMid?"premium":"discount"):null;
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
  return {timeframe:payload.timeframe,status:"ok",price:round(+last.close,3),trend:s.trend,structure:s.label,swings:s,ote,premiumDiscount,additionalLevels:extraLevels,internalLiquidity,dayRegime,dayRange:round(dayRange,3),dayExpansion:round(dayRange/Math.max(a*Math.sqrt(24),0.00001),2),range,phase,atr:round(a,3),atrPercent:round(atrPct,3),atrRank,atrStrength,adx:adxValue,trendStrength:adxValue?.strength||"недостаточно данных",trendDirection:adxValue?.direction||"не определено",zones,candleAssessment,volatility,volatilityChange:compression?"затухает":expansion?"расширяется":"стабильна",volatilityRatio:round(volRatio,2),marketMode,impulse:{direction:s.trend==="бычья"?"BUY":s.trend==="медвежья"?"SELL":null,state:directionalImpulse?"усиливается":compression?"ослабевает":"без нового импульса"},stochastic:st,stochasticDivergence:stDiv,williamsR:{period:14,divergence:wrDiv},liquiditySweep,scalpGuidance:scalpPlan,ema20:round(e20,3),ema50:round(e50,3),smt,levels,liquidity:{equalHighs:levels.equalHighs,equalLows:levels.equalLows,externalHigh:s.swingHigh,externalLow:s.swingLow,protectedHigh:s.protectedHigh,protectedLow:s.protectedLow,internalHigh:s.idmHigh,internalLow:s.idmLow,internal:s.idm,sweep:liquiditySweep},probability:{buy:buyScore,sell:100-buyScore,confidence,method:"эвристический технический score"},bars:bars.length,candles:bars.slice(-60),barTime:last.time,updatedAt:new Date().toISOString()};
}
function buildTradeScenario(reports={}){
  const h4=reports.H4,h1=reports.H1,m15=reports.M15,m5=reports.M5,m1=reports.M1;
  const ready=r=>r?.status==="ok"&&r?.feedFresh!==false;
  const buy=ready(h4)&&ready(h1)&&h4.trend==="бычья"&&h1.trend==="бычья";
  const sell=ready(h4)&&ready(h1)&&h4.trend==="медвежья"&&h1.trend==="медвежья";
  const direction=buy?"BUY":sell?"SELL":null,zone=direction?(h4?.ote||h1?.ote):null;
  const price=Number(m1?.price??m5?.price),inZone=Boolean(zone&&Number.isFinite(price)&&price>=Number(zone.low)&&price<=Number(zone.high));
  const locationOK=direction==="BUY"?(h4?.premiumDiscount==="discount"||h1?.premiumDiscount==="discount"):direction==="SELL"?(h4?.premiumDiscount==="premium"||h1?.premiumDiscount==="premium"):false;
  const sweepDirection=m15?.liquiditySweep?.direction,m15Sweep=direction==="BUY"?sweepDirection==="низ":direction==="SELL"?sweepDirection==="верх":false;
  const crossed=(r,dir)=>{const bars=Array.isArray(r?.candles)?r.candles:[],closed=bars.some(x=>Object.prototype.hasOwnProperty.call(x||{},"isOpen"))?bars.filter(x=>x?.isOpen===false):bars.slice(0,-1),level=Number(dir==="BUY"?r?.swings?.swingHigh:r?.swings?.swingLow);if(!Number.isFinite(level))return false;const recent=closed.slice(-5);return recent.some((c,i)=>i>0&&(dir==="BUY"?Number(c.close)>level&&Number(recent[i-1].close)<=level:Number(c.close)<level&&Number(recent[i-1].close)>=level));};
  const m5Shift=direction?crossed(m5,direction):false,m1Shift=direction?crossed(m1,direction):false;
  const bars5=Array.isArray(m5?.candles)?m5.candles:[],closed5=bars5.some(x=>Object.prototype.hasOwnProperty.call(x||{},"isOpen"))?bars5.filter(x=>x?.isOpen===false):bars5.slice(0,-1);
  const m5Impulse=closed5.slice(-3).some(c=>{const range=Number(c.high)-Number(c.low),body=Math.abs(Number(c.close)-Number(c.open));return range>0&&body/range>=.65&&(direction==="BUY"?Number(c.close)>Number(c.open):direction==="SELL"?Number(c.close)<Number(c.open):false);});
  const bars1=Array.isArray(m1?.candles)?m1.candles:[],closed1=bars1.some(x=>Object.prototype.hasOwnProperty.call(x||{},"isOpen"))?bars1.filter(x=>x?.isOpen===false):bars1.slice(0,-1),m1Candle=closed1.at(-1);
  const m1CandleOK=direction==="BUY"?Number(m1Candle?.close)>Number(m1Candle?.open):direction==="SELL"?Number(m1Candle?.close)<Number(m1Candle?.open):false,m1Confirmed=m1Shift&&m1CandleOK;
  const entry=Number(m1?.price),stopBase=direction==="BUY"?Number(m1?.swings?.protectedLow??m1?.swings?.swingLow??m5?.swings?.protectedLow):direction==="SELL"?Number(m1?.swings?.protectedHigh??m1?.swings?.swingHigh??m5?.swings?.protectedHigh):NaN;
  const atrValue=Number(m1?.atr??m5?.atr??0),buffer=Math.max(atrValue*.15,.25),stopLoss=direction==="BUY"?stopBase-buffer:direction==="SELL"?stopBase+buffer:null;
  const targetLevels=direction==="BUY"?(m15?.levels?.above||[]).map(Number).filter(x=>x>entry).sort((a,b)=>a-b):(m15?.levels?.below||[]).map(Number).filter(x=>x<entry).sort((a,b)=>b-a);
  const tp1=targetLevels[0]??(direction==="BUY"&&Number(h1?.swings?.swingHigh)>entry?Number(h1.swings.swingHigh):direction==="SELL"&&Number(h1?.swings?.swingLow)<entry?Number(h1.swings.swingLow):null);
  const tp2=direction==="BUY"?(Number(h4?.swings?.swingHigh)>entry?Number(h4.swings.swingHigh):null):(direction==="SELL"?(Number(h4?.swings?.swingLow)<entry?Number(h4.swings.swingLow):null):null);
  const validStop=Number.isFinite(stopLoss)&&(direction==="BUY"?stopLoss<entry:stopLoss>entry),validTarget=Number.isFinite(tp1)&&(direction==="BUY"?tp1>entry:tp1<entry),rr=validStop&&validTarget?Math.abs(tp1-entry)/Math.abs(entry-stopLoss):null;
  const entryConfirmed=Boolean(direction&&inZone&&locationOK&&m15Sweep&&m5Shift&&m5Impulse&&m1Confirmed&&rr!==null&&rr>=1.2);
  const label=!direction?"Ожидаем согласование H4/H1":!locationOK||!inZone?"Ожидаем Discount/Premium и OTE":!m15Sweep?"Ожидаем sweep M15":!m5Shift||!m5Impulse?"Ожидаем MSS/CHoCH и displacement M5":!m1Confirmed?"Ожидаем подтверждение M1":!validStop||!validTarget||rr<1.2?"M1 подтверждён, но SL/TP/RR не прошли проверку":"ВХОД ПОДТВЕРЖДЁН";
  const stages=[{tf:"H4",status:direction?direction+" · "+h4.trend:"нет единого направления"},{tf:"H1",status:direction&&h1.trend===h4.trend?"согласован с H4":"не согласован / нет данных"},{tf:"H4/H1",status:locationOK&&inZone?"цена в OTE":"ожидаем нужную Premium/Discount и OTE"},{tf:"M15",status:m15Sweep?(direction==="BUY"?"SSL снята":"BSL снята"):"sweep не подтверждён"},{tf:"M5",status:m5Shift&&m5Impulse?"структура + displacement подтверждены":"ожидаем MSS/CHoCH + displacement"},{tf:"M1",status:m1Confirmed?"структура и свеча подтверждены":"вход не подтверждён"}];
  const key=[direction||"WAIT",locationOK&&inZone?"OTE":"NO_OTE",m15Sweep?"SWEEP":"NO_SWEEP",m5Shift&&m5Impulse?"M5_OK":"M5_WAIT",m1Confirmed?"M1_OK":"M1_WAIT",entryConfirmed?"PLAN_OK":"PLAN_WAIT"].join(":");
  return {direction,label,key,stages,entryConfirmed,entry:entryConfirmed?entry:null,stopLoss:entryConfirmed?round(stopLoss,3):null,tp1:entryConfirmed?round(tp1,3):null,tp2:entryConfirmed&&Number.isFinite(tp2)?round(tp2,3):null,riskReward:entryConfirmed?round(rr,2):null,zone:zone?{low:round(Number(zone.low),3),high:round(Number(zone.high),3),source:h4?.ote?"H4":"H1"}:null};
}){
  const h4=reports.H4,h1=reports.H1,m15=reports.M15,m5=reports.M5,m1=reports.M1;
  const ready=r=>r?.status==="ok"&&r?.feedFresh!==false;
  const buy=ready(h4)&&ready(h1)&&h4.trend==="бычья"&&h1.trend==="бычья";
  const sell=ready(h4)&&ready(h1)&&h4.trend==="медвежья"&&h1.trend==="медвежья";
  const direction=buy?"BUY":sell?"SELL":null;
  const zone=direction==="BUY"?(h4?.ote||h1?.ote):direction==="SELL"?(h4?.ote||h1?.ote):null;
  const price=Number(m1?.price??m5?.price),inZone=Boolean(zone&&Number.isFinite(price)&&price>=Number(zone.low)&&price<=Number(zone.high));
  const locationOK=direction==="BUY"?(h4?.premiumDiscount==="discount"||h1?.premiumDiscount==="discount"):direction==="SELL"?(h4?.premiumDiscount==="premium"||h1?.premiumDiscount==="premium"):false;
  const sweepDirection=m15?.liquiditySweep?.direction;
  const m15Sweep=direction==="BUY"?sweepDirection==="низ":direction==="SELL"?sweepDirection==="верх":false;
  const m5Shift=direction==="BUY"?(m5?.swings?.bos==="вверх"||m5?.swings?.choch==="CHoCH вверх"):(direction==="SELL"?(m5?.swings?.bos==="вниз"||m5?.swings?.choch==="CHoCH вниз"):false);
  const m5Impulse=m5?.impulse?.state==="усиливается"||m5?.marketMode==="Импульс"||m5?.marketMode==="Усиление импульса";
  const m1Bars=Array.isArray(m1?.candles)?m1.candles:[],m1Closed=m1Bars.some(x=>x?.isOpen===true)?m1Bars.filter(x=>!x.isOpen):m1Bars,m1Candle=m1Closed.at(-1);
  const m1Shift=direction==="BUY"?(m1?.swings?.bos==="вверх"||m1?.swings?.choch==="CHoCH вверх"):(direction==="SELL"?(m1?.swings?.bos==="вниз"||m1?.swings?.choch==="CHoCH вниз"):false);
  const m1CandleOK=direction==="BUY"?Number(m1Candle?.close)>Number(m1Candle?.open):direction==="SELL"?Number(m1Candle?.close)<Number(m1Candle?.open):false;
  const m1Confirmed=m1Shift&&m1CandleOK;
  const entry=Number(m1?.price);
  const stopBase=direction==="BUY"?Number(m1?.swings?.protectedLow??m1?.swings?.swingLow??m5?.swings?.protectedLow):direction==="SELL"?Number(m1?.swings?.protectedHigh??m1?.swings?.swingHigh??m5?.swings?.protectedHigh):NaN;
  const atrValue=Number(m1?.atr??m5?.atr??0),buffer=Math.max(atrValue*.15,.25);
  const stopLoss=direction==="BUY"?stopBase-buffer:direction==="SELL"?stopBase+buffer:null;
  const targetLevels=direction==="BUY"?(m15?.levels?.above||[]).map(Number).filter(x=>x>entry).sort((a,b)=>a-b):(m15?.levels?.below||[]).map(Number).filter(x=>x<entry).sort((a,b)=>b-a);
  const tp1=targetLevels[0]??(direction==="BUY"&&Number(h1?.swings?.swingHigh)>entry?Number(h1.swings.swingHigh):direction==="SELL"&&Number(h1?.swings?.swingLow)<entry?Number(h1.swings.swingLow):null);
  const tp2=direction==="BUY"?(Number(h4?.swings?.swingHigh)>entry?Number(h4.swings.swingHigh):null):(direction==="SELL"?(Number(h4?.swings?.swingLow)<entry?Number(h4.swings.swingLow):null):null);
  const validStop=Number.isFinite(stopLoss)&&(direction==="BUY"?stopLoss<entry:stopLoss>entry);
  const validTarget=Number.isFinite(tp1)&&(direction==="BUY"?tp1>entry:tp1<entry);
  const rr=validStop&&validTarget?Math.abs(tp1-entry)/Math.abs(entry-stopLoss):null;
  const entryConfirmed=Boolean(direction&&inZone&&locationOK&&m15Sweep&&m5Shift&&m5Impulse&&m1Confirmed&&rr!==null&&rr>=1.2);
  let label=!direction?"Ожидаем согласование H4/H1":!locationOK||!inZone?"Ожидаем Discount/Premium и OTE":!m15Sweep?"Ожидаем sweep M15":!m5Shift||!m5Impulse?"Ожидаем MSS/CHoCH и displacement M5":!m1Confirmed?"Ожидаем подтверждение M1":!validStop||!validTarget||rr<1.2?"M1 подтверждён, но план SL/TP не прошёл проверку":"ВХОД ПОДТВЕРЖДЁН";
  const stages=[
    {tf:"H4",status:direction?direction+" · "+h4.trend:"нет единого направления"},
    {tf:"H1",status:direction&&h1.trend===h4.trend?"согласован с H4":"не согласован / нет данных"},
    {tf:"H4/H1",status:locationOK&&inZone?"цена в OTE":"ожидаем нужную Premium/Discount и OTE"},
    {tf:"M15",status:m15Sweep?(direction==="BUY"?"SSL снята":"BSL снята"):"sweep не подтверждён"},
    {tf:"M5",status:m5Shift&&m5Impulse?"структура + displacement подтверждены":"ожидаем MSS/CHoCH + displacement"},
    {tf:"M1",status:m1Confirmed?"структура и свеча подтверждены":"вход не подтверждён"}
  ];
  const key=[direction||"WAIT",locationOK&&inZone?"OTE": "NO_OTE",m15Sweep?"SWEEP":"NO_SWEEP",m5Shift&&m5Impulse?"M5_OK":"M5_WAIT",m1Confirmed?"M1_OK":"M1_WAIT",entryConfirmed?"PLAN_OK":"PLAN_WAIT"].join(":");
  return {direction,label,key,stages,entryConfirmed,entry:entryConfirmed?entry:null,stopLoss:entryConfirmed?round(stopLoss,3):null,tp1:entryConfirmed?round(tp1,3):null,tp2:entryConfirmed&&Number.isFinite(tp2)?round(tp2,3):null,riskReward:entryConfirmed?round(rr,2):null,zone:zone?{low:round(Number(zone.low),3),high:round(Number(zone.high),3),source:h4?.ote?"H4":"H1"}:null};
}
export { analyze, buildTradeScenario };
