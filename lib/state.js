import { list, get, put } from "@vercel/blob";
const KEY="gulsiya/monitor-state.json";
const memory=globalThis;
if(!memory.__gulsiyaGoldState) memory.__gulsiyaGoldState={latest:{},packetCount:0,lastReceived:null,events:[],alertKeys:[]};

async function readBlob(){
  if(!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try{
    const {blobs}=await list({prefix:KEY,limit:1,access:"private"});
    if(!blobs?.length) return null;
    const result=await get(blobs[0].pathname,{access:"private"});
    if(!result || result.statusCode!==200 || !result.stream) return null;
    return await new Response(result.stream).json();
  }catch(e){console.error("Private Blob read failed",e);return null;}
}
async function persist(s){
  if(!process.env.BLOB_READ_WRITE_TOKEN || memory.__gulsiyaBlobSuspended) return false;
  try{
    await put(KEY,JSON.stringify(s),{access:"private",addRandomSuffix:false,allowOverwrite:true,contentType:"application/json"});
    return true;
  }catch(e){if(/suspend|quota|limit.exceed/i.test(String(e?.message||e)))memory.__gulsiyaBlobSuspended=true;console.error("Private Blob write failed",e);return false;}
}
export async function getState(){
  if(!memory.__gulsiyaGoldState.__loaded){
    const stored=await readBlob();
    if(stored) memory.__gulsiyaGoldState={...stored,__loaded:true};
    else memory.__gulsiyaGoldState.__loaded=true;
  }
  return memory.__gulsiyaGoldState;
}
export async function saveFeed(payload){
  const s=await getState(),tf=String(payload.timeframe||"UNKNOWN").toUpperCase();
  s.packetCount=(s.packetCount||0)+1;s.lastReceived=new Date().toISOString();s.latest[tf]={...payload,receivedAt:s.lastReceived};
  s.persistence=await persist(s)?"vercel_blob_private":"memory_only";
  return s;
}
export async function setTelegramChatId(chatId){
  const s=await getState();
  s.telegramChatId=String(chatId);
  await persist(s);
  return true;
}
export async function addEvent(event){
  const s=await getState(),key=event.key;
  if(key&&s.alertKeys?.includes(key)) return false;
  if(key) s.alertKeys=[...(s.alertKeys||[]),key].slice(-300);
  s.events=[{...event,at:new Date().toISOString()},...(s.events||[])].slice(0,100);
  await persist(s);return true;
}
