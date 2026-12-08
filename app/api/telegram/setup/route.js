export const runtime="nodejs";
export async function GET(request){
  const key=new URL(request.url).searchParams.get("key");
  if(!process.env.SETUP_SECRET||!key||key!==process.env.SETUP_SECRET)return Response.json({ok:false},{status:401});
  const token=process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BOT_TOKEN1;
  const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
  if(!token||!secret)return Response.json({ok:false,error:"Telegram token or webhook secret is not configured"},{status:503});
  const url="https://gulsiya-gold-ai-monitor.vercel.app/api/telegram/webhook";
  const response=await fetch(`https://api.telegram.org/bot${token}/setWebhook`,{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({url,secret_token:secret,allowed_updates:["message"],drop_pending_updates:false})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok)return Response.json({ok:false,error:result.description||"Telegram setWebhook failed"},{status:502});
  return Response.json({ok:true,webhookConfigured:true,url});
}
