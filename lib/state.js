import { list, get, put } from "@vercel/blob";

const KEY = "gulsiya/exness-state.json";
const TABLE = process.env.SUPABASE_STATE_TABLE || "exness_monitor_state";
const MAX_BARS = 300, MAX_EVENTS = 100, MAX_ALERT_KEYS = 300, PERSIST_INTERVAL_MS = 30_000;
const memory = globalThis;
const supabase = () => ({ url: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY });
if (!memory.__gulsiyaGoldState) memory.__gulsiyaGoldState = { latest:{}, packetCount:0, lastReceived:null, events:[], alertKeys:[], signalStates:{} };

async function readSupabase(){
  const {url,key}=supabase();
  if(!url||!key||! /^[a-z_][a-z0-9_]*$/i.test(TABLE))return null;
  const response=await fetch(url.replace(/\/$/,"")+"/rest/v1/"+TABLE+"?id=eq.1&select=state&limit=1",{headers:{apikey:key,Authorization:"Bearer "+key,accept:"application/json"},cache:"no-store"});
  if(!response.ok)throw new Error("Supabase read HTTP "+response.status);
  const rows=await response.json();
  return rows?.[0]?.state||null;
}
async function writeSupabase(state){
  const {url,key}=supabase();
  if(!url||!key||! /^[a-z_][a-z0-9_]*$/i.test(TABLE))return null;
  const response=await fetch(url.replace(/\/$/,"")+"/rest/v1/"+TABLE+"?on_conflict=id",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"content-type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({id:1,state,updated_at:new Date().toISOString()})});
  if(!response.ok)throw new Error("Supabase write HTTP "+response.status);
  return "supabase";
}
async function readBlob(){
  if(!process.env.BLOB_READ_WRITE_TOKEN)return null;
  try{const {blobs}=await list({prefix:KEY,limit:1,access:"private"});if(!blobs?.length)return null;const result=await get(blobs[0].pathname,{access:"private"});if(!result||result.statusCode!==200||!result.stream)return null;return await new Response(result.stream).json();}
  catch(error){console.error("Private Blob read failed",error);return null;}
}
async function persist(state,force=false){
  if(memory.__gulsiyaPersistInFlight)return "pending";
  const now=Date.now(),last=memory.__gulsiyaLastPersistAttempt||0;
  if(!force&&now-last<PERSIST_INTERVAL_MS)return "pending";
  memory.__gulsiyaLastPersistAttempt=now;memory.__gulsiyaPersistInFlight=true;
  try{
    if(supabase().url&&supabase().key)return await writeSupabase(state);
    if(!process.env.BLOB_READ_WRITE_TOKEN)return "unavailable";
    await put(KEY,JSON.stringify(state),{access:"private",addRandomSuffix:false,allowOverwrite:true,contentType:"application/json"});
    return "vercel_blob_private";
  }catch(error){console.error("Monitor state persistence failed",error);return "failed";}
  finally{memory.__gulsiyaPersistInFlight=false;}
}
function markPersistence(state,result){if(result==="supabase"||result==="vercel_blob_private")state.persistence=result;else if(result==="failed"||result==="unavailable")state.persistence="memory_only";else if(!state.persistence)state.persistence="pending";}
export async function getState(){
  if(!memory.__gulsiyaGoldState.__loaded){
    let stored=null;
    try{stored=supabase().url&&supabase().key?await readSupabase():await readBlob();}
    catch(error){console.error("Monitor state read failed",error);}
    if(stored)memory.__gulsiyaGoldState={...stored,latest:stored.latest||{},events:(stored.events||[]).filter(e=>!/(?:sweep|снята|не снята|ликвидность не снята)/i.test(String(e.label||""))).slice(0,MAX_EVENTS),alertKeys:(stored.alertKeys||[]).slice(-MAX_ALERT_KEYS),signalStates:stored.signalStates||{},__loaded:true};
    else memory.__gulsiyaGoldState.__loaded=true;
  }
  return memory.__gulsiyaGoldState;
}
export async function saveFeed(payload){
  const state=await getState(),timeframe=String(payload.timeframe||"UNKNOWN").toUpperCase();
  state.packetCount=(state.packetCount||0)+1;state.lastReceived=new Date().toISOString();
  state.latest[timeframe]={...payload,timeframe,gold:Array.isArray(payload.gold)?payload.gold.slice(-MAX_BARS):[],silver:Array.isArray(payload.silver)?payload.silver.slice(-MAX_BARS):[],receivedAt:state.lastReceived};
  markPersistence(state,await persist(state));return state;
}
export async function setTelegramChatId(chatId){const state=await getState();state.telegramChatId=String(chatId);markPersistence(state,await persist(state,true));return true;}
export async function clearTelegramChatId(){const state=await getState();delete state.telegramChatId;markPersistence(state,await persist(state,true));return true;}
export async function addEvent(event){
  const state=await getState(),key=event.key;
  if(key&&state.alertKeys?.includes(key))return false;
  if(key)state.alertKeys=[...(state.alertKeys||[]),key].slice(-MAX_ALERT_KEYS);
  state.events=[{...event,at:new Date().toISOString()},...(state.events||[])].slice(0,MAX_EVENTS);
  markPersistence(state,await persist(state,true));return true;
}
export async function setSignalState(timeframe,signalState){
  const state=await getState(),current=state.signalStates?.[timeframe]||{};
  if(JSON.stringify(current)===JSON.stringify(signalState))return true;
  state.signalStates={...(state.signalStates||{}),[timeframe]:signalState};
  markPersistence(state,await persist(state,true));
  return true;
}
export async function saveFundamental(payload){
  const state=await getState();state.fundamental={...payload,updatedAt:payload.updatedAt||new Date().toISOString()};
  markPersistence(state,await persist(state,true));return state.fundamental;
}
