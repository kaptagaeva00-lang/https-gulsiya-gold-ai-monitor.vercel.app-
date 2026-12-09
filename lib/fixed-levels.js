export const FIXED_LEVELS = {
  H1: [3828.12,3789.06,3750,3710.94,3671.88,3632.81,3593.75,3554.69,3515.62,3476.56,3437.50,3398.44,3359.38],
  H4: [4687.50,4531.25,4375,4218.75,4062.50,3906.25,3750,3593.75,3437.50,3281.25,3125,2968.75,2812.50,2656.25,2500,2343.75,2187.50],
  D1: [5625,5312.5,5000,4687.5,4375,4062.5,3750,3437.5,3125,2812.5,2500,2187.5,1875],
  W1: [5625,5312.5,5000,4687.5,4375,4062.5,3750,3437.5,3125,2812.5,2500,2187.5,1875],
  MN1: [6250,5625,5000,4375,3750,3125,2500,1875,1250,625]
};
export const APPROACH_USD = 3;
const SOURCE_TFS = Object.keys(FIXED_LEVELS);
export function levelConfluences(){
 const map=new Map();
 for(const [timeframe,values] of Object.entries(FIXED_LEVELS)) for(const price of values){
  const key=price.toFixed(2); const row=map.get(key)||{price,timeframes:[]};
  row.timeframes.push(timeframe);map.set(key,row);
 }
 return [...map.values()].sort((a,b)=>b.price-a.price);
}
// Approach is evaluated on every feed timeframe; wick/close events only on the level's own candle timeframe.
export function assessFixedLevels(tf,bars){
 if(!Array.isArray(bars)||bars.length<2)return [];
 // The MT5 EA sends closed bars only (CopyRates shift=1). Therefore the last
 // element is the latest CLOSED candle, not a live/in-progress candle.
 const closed=bars.at(-1),previous=bars.at(-2);
 if(!closed||!previous)return [];
 const events=[];
 const lo=Number(closed.low),hi=Number(closed.high),open=Number(closed.open),close=Number(closed.close),prevClose=Number(previous.close);
 const valid=[lo,hi,open,close,prevClose].every(Number.isFinite);
 for(const sourceTf of SOURCE_TFS){
  for(const level of FIXED_LEVELS[sourceTf]){
   const distance=Math.abs(close-level);
   if(Number.isFinite(distance)&&distance<=APPROACH_USD){
    events.push({type:"APPROACH",sourceTf,price:level,barTime:closed.time,distance:Number(distance.toFixed(2))});
   }
   if(tf!==sourceTf||!valid)continue;
   const touched=lo<=level&&hi>=level;
   const bodyCross=Math.min(open,close)<=level&&Math.max(open,close)>=level;
   const crossedUp=prevClose<=level&&close>level;
   const crossedDown=prevClose>=level&&close<level;
   if(touched&&!bodyCross){
    events.push({type:close>level?"WICK_TOUCH_CLOSE_ABOVE":close<level?"WICK_TOUCH_CLOSE_BELOW":"WICK_TOUCH_CLOSE_AT",sourceTf,price:level,barTime:closed.time,open,high:hi,low:lo,close});
   }else if(bodyCross||crossedUp||crossedDown){
    events.push({type:close>level?"BODY_CROSS_CLOSE_ABOVE":close<level?"BODY_CROSS_CLOSE_BELOW":"BODY_CROSS_CLOSE_AT",sourceTf,price:level,barTime:closed.time,open,high:hi,low:lo,close});
   }
  }
 }
 return events;
}
