const avg = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
function stochastic(bars, period=14, smooth=3) {
  if (bars.length < period) return null;
  const w=bars.slice(-period), hi=Math.max(...w.map(x=>+x.high)), lo=Math.min(...w.map(x=>+x.low));
  const k=hi===lo?50:100*(+bars.at(-1).close-lo)/(hi-lo);
  const ks=bars.slice(-Math.min(bars.length,period+smooth-1)).map((_,i,arr)=>{
    const end=bars.length-arr.length+i+1, sub=bars.slice(Math.max(0,end-period),end);
    if(!sub.length)return 50; const h=Math.max(...sub.map(x=>+x.high)),l=Math.min(...sub.map(x=>+x.low));
    return h===l?50:100*(+sub.at(-1).close-l)/(h-l);
  });
  return {k:+k.toFixed(1),d:+avg(ks.slice(-smooth)).toFixed(1)};
}
function atr(bars, period=14) {
  const tr=bars.slice(1).map((b,i)=>Math.max(+b.high- +b.low,Math.abs(+b.high- +bars[i].close),Math.abs(+b.low- +bars[i].close)));
  return +avg(tr.slice(-period)).toFixed(3);
}
function pivots(bars, n=2) {
  const highs=[],lows=[];
  for(let i=n;i<bars.length-n;i++){
    const h=+bars[i].high,l=+bars[i].low;
    if(bars.slice(i-n,i+n+1).every((b,j)=>j===n||h>+b.high)) highs.push({i,price:h});
    if(bars.slice(i-n,i+n+1).every((b,j)=>j===n||l<+b.low)) lows.push({i,price:l});
  }
  return {highs,lows};
}
export function analyze(payload, silverPayload=null) {
  const bars=Array.isArray(payload.gold)?payload.gold:[];
  if(bars.length<20) return {timeframe:payload.timeframe, status:"недостаточно данных", bars:bars.length};
  const last=bars.at(-1), prev=bars.at(-2), ps=pivots(bars), st=stochastic(bars), a=atr(bars);
  const recent=bars.slice(-20), range=Math.max(...recent.map(x=>+x.high))-Math.min(...recent.map(x=>+x.low));
  const avgRange=avg(recent.map(x=>+x.high- +x.low));
  const compression=avgRange>0 && (+last.high- +last.low)<avgRange*0.65;
  const highs=ps.highs.slice(-2), lows=ps.lows.slice(-2);
  const brokeUp=ps.highs.length>0 && +last.close>ps.highs.at(-1).price && +prev.close<=ps.highs.at(-1).price;
  const brokeDown=ps.lows.length>0 && +last.close<ps.lows.at(-1).price && +prev.close>=ps.lows.at(-1).price;
  const trend=highs.length===2&&lows.length===2?(highs[1].price>highs[0].price&&lows[1].price>lows[0].price?"восходящая":highs[1].price<highs[0].price&&lows[1].price<lows[0].price?"нисходящая":"боковая"):"не определён";
  let smt="нет подтверждённого SMT";
  if(silverPayload?.gold?.length>=20 && silverPayload?.silver?.length>=20) {
    const x=silverPayload.gold.slice(-10),y=silverPayload.silver.slice(-10);
    const goldHH=+x.at(-1).high>Math.max(...x.slice(0,-1).map(z=>+z.high));
    const goldLL=+x.at(-1).low<Math.min(...x.slice(0,-1).map(z=>+z.low));
    const silHH=+y.at(-1).high>Math.max(...y.slice(0,-1).map(z=>+z.high));
    const silLL=+y.at(-1).low<Math.min(...y.slice(0,-1).map(z=>+z.low));
    if(goldLL&&!silLL)smt="бычья SMT: золото обновило минимум, серебро — нет";
    if(goldHH&&!silHH)smt="медвежья SMT: золото обновило максимум, серебро — нет";
  }
  const direction=brokeUp?"BOS вверх":brokeDown?"BOS вниз":trend;
  return {timeframe:payload.timeframe,price:+last.close,trend,structure:direction,consolidation:compression?"возможное сжатие диапазона":"нет явного сжатия",range:+range.toFixed(3),atr:a,stochastic:st,smt,bars:bars.length,barTime:last.time,levels:{resistance:ps.highs.slice(-3).map(x=>x.price),support:ps.lows.slice(-3).map(x=>x.price)},updatedAt:new Date().toISOString()};
}
