export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request){
  const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
  if(!secret||request.headers.get("x-setup-secret")!==secret)return Response.json({ok:false,error:"Unauthorized"},{status:401});
  if(!/^[A-Za-z0-9_-]{1,256}$/.test(secret))return Response.json({ok:false,error:"TELEGRAM_WEBHOOK_SECRET must contain only letters, numbers, underscore or hyphen"},{status:400});
  const token=process.env.TELEGRAM_BOT_TOKEN;
  if(!token)return Response.json({ok:false,error:"TELEGRAM_BOT_TOKEN is not configured"},{status:400});
  const base=(process.env.NEXT_PUBLIC_MONITOR_URL||"https://gulsiya-gold-ai-monitor.vercel.app").replace(/\/$/,"");
  const webhookUrl=base+"/api/telegram/webhook";
  const response=await fetch("https://api.telegram.org/bot"+token+"/setWebhook",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:webhookUrl,secret_token:secret,allowed_updates:["message","callback_query"],drop_pending_updates:false})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok)return Response.json({ok:false,error:result.description||"Telegram setWebhook failed"},{status:502});
  return Response.json({ok:true,webhookUrl,description:result.description||"Webhook registered"});
}
