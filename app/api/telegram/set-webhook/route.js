export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request){
 const token=process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BOT_TOKEN1;
 const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
 const setupKey=process.env.TELEGRAM_SETUP_KEY;
 const supplied=new URL(request.url).searchParams.get("key");
 if(!setupKey||!supplied||supplied!==setupKey)return Response.json({ok:false,error:"Unauthorized"},{status:401});
 if(!token||!secret)return Response.json({ok:false,error:"Telegram production credentials are incomplete."},{status:503});
 const meResponse=await fetch("https://api.telegram.org/bot"+token+"/getMe");
 const me=await meResponse.json().catch(()=>({}));
 if(!meResponse.ok||!me.ok||String(me.result?.username||"").toLowerCase()!=="gulsiya_bot"){
  return Response.json({ok:false,error:"Configured token does not belong to @Gulsiya_bot. No webhook was changed."},{status:409});
 }
 let base=process.env.NEXT_PUBLIC_MONITOR_URL||"https://exness-new-gulsiya.vercel.app";
 if(base.endsWith("/"))base=base.slice(0,-1);
 const url=base+"/api/telegram/webhook";
 const response=await fetch("https://api.telegram.org/bot"+token+"/setWebhook",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url,secret_token:secret,allowed_updates:["message","edited_message","callback_query"]})
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.ok)return Response.json({ok:false,error:result.description||"Telegram setWebhook failed"},{status:502});
 return Response.json({ok:true,bot:me.result.username,webhook:url,description:result.description||"Webhook configured"});
}
