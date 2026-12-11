const avg = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
const round = (n,d=2) => Number.isFinite(n) ? +n.toFixed(d) : null;
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));

function atr(bars, period=14) {
  const tr=bars.slice(1).map((b,i)=>Math.max(+b.high- +b.low,Math.abs(+b.high- +bars[i].close),Math.abs(+b.low- +bars[i].close)));
  return avg(tr.slice(-period));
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
    if(bars.¶»§q«^