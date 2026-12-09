export const FIXED_LEVELS = {
  H1: [3828.12,3789.06,3750,3710.94,3671.88,3632.81,3593.75,3554.69,3515.62,3476.56,3437.50,3398.44,3359.38],
  H4: [4687.50,4531.25,4375,4218.75,4062.50,3906.25,3750,3593.75,3437.50,3281.25,3125,2968.75,2812.50,2656.25,2500,2343.75,2187.50],
  D1: [5625,5312.5,5000,4687.5,4375,4062.5,3750,3437.5,3125,2812.5,2500,2187.5,1875],
  W1: [5625,5312.5,5000,4687.5,4375,4062.5,3750,3437.5,3125,2812.5,2500,2187.5,1875],
  MN1: [6250,5625,5000,4375,3750,3125,2500,1875,1250,625]
};
export const APPROACH_USD = 3;
export function levelConfluences(){
 const map=new Map();
 for(const [timeframe,values] of Object.entries(FIXED_LEVELS)) for(const price of values){
  const key=price.toFixed(2); const row=map.get(key)||{price,timeframes:[]};
  row.timeframes.push(timeframe);map.set(key,row);
 }
 return [...map.values()].sort((a,b)=>b.price-a.price);
}
export function assessFixedLevels(tf,bars){
 if(!FIXED_LEVELS[tf]||!Array.isArray(bars)||bars.length<2)return [];
 const c=bars.at(-2),last=bars.at(-1); if(!c)return [];
 const events=[];
 for(const sourceTf of Object.keys(FIXED_LEVELS)){
  for(const level of FIXED_LEVELS[sourceTf]){
   const d=Math.abs(+last.close-level);
   if(d<=APPROACH_USD)events.push({type:"APPROACH",sourceTf,price:level,barTime:last.time,distance:+d.toFixed(2)});
   if(+c.low<=level&&+c.high>=level){
    const above=+c.close>level,below=+c.close<level;
    events.push({type:above?"WICK_TOUCH_CLOSE_ABOVE":below?"WICK_TOUCH_CLOSE_BELOW":"WICK_TOUCH_CLOSE_AT",sourceTf,price:level,barTime:c.time,open:+c.open,high:+c.high,low:+c.low,close:+c.close});
   }
  }
 }
 return events;
}
