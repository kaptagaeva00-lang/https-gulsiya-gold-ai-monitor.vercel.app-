export const runtime="nodejs";
export const dynamic="force-dynamic";
export const revalidate=0;
const first=(o,keys)=>{for(const k of keys)if(o?.[k]!==undefined&&o?.[k]!==null)return o[k];return null};
function rows(v,d=0){if(Array.isArray(v))return v.length&&typeof v[0]==="object"?v:null;if(!v||typeof v!=="object"||d>5)return null;for(const k of ["events","data","results","items","calendar"]){const x=rows(v[k],d+1);if(x)return x}return null}
function iso(v){if(v===null||v===undefined)return null;const n=typeof v==="number"||/^\\d+$/.test(String(v))?Number(v):Date.parse(v);if(!Number.isFinite(n))return null;return new Date(n<1e11?n*1000:n).toISOString()}
export async function GET(){
 const url="https://biquote.io/api/calendar?countries=US&importance=high";
 try{
  const r=await fetch(url,{cache:"no-store",headers:{accept:"application/json"},signal:AbortSignal.timeout(10000)});
  const raw=await r.text();if(!r.ok)throw new Error("Biquote calendar HTTP "+r.status);
  let payload;try{payload=JSON.parse(raw)}catch{throw new Error("Biquote calendar returned non-JSON")}
  const list=rows(payload);if(!list)throw new Error("Unrecognized Biquote calendar schema");
  const events=list.map((x,i)=>{const actual=first(x,["actual","actualValue","actual_value"]),forecast=first(x,["forecast","consensus","estimate"]),previous=first(x,["previous","previousValue","previous_value"]);return{
   id:String(first(x,["id","eventId","event_id"])||i),event:String(first(x,["event","title","name","eventName"])||"Economic event"),
   time:iso(first(x,["time","datetime","date","scheduledAt","scheduled_at","timestamp","releaseTime"])),
   country:first(x,["country","countryCode","country_code"])||"US",currency:first(x,["currency","currencyCode"])||"USD",
   importance:first(x,["importance","impact","impactLevel"])||"high",actual,forecast,previous,
   status:actual!==null&&actual!==""?"released":"scheduled",source:"Biquote API"
  }}).filter(x=>x.time).sort((a,b)=>Date.parse(a.time)-Date.parse(b.time));
  return Response.json({ok:true,source:"Biquote",fetchedAt:new Date().toISOString(),timezone:"Asia/Bishkek",events,limitations:{schema:"Provider response normalized from available fields; missing values remain null."}},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return Response.json({ok:false,source:"Biquote",error:String(e?.message||e),events:[]},{status:502,headers:{"Cache-Control":"no-store"}})}
}