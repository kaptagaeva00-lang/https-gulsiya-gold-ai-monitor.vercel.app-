import { setTelegramChatId } from "@/lib/state";
import { sendTelegram } from "@/lib/telegram";
export const runtime="nodejs";

export async function POST(request){
  const expected=process.env.TELEGRAM_WEBHOOK_SECRET;
  const supplied=request.headers.get("x-telegram-bot-api-secret-token");
  if(!expected||!supplied||supplied!==expected)return Response.json({ok:false},{status:401});
  let update;try{update=await request.json()}catch{return Response.json({ok:false},{status:400})}
  const message=update?.message||update?.edited_message;
  const chatId=message?.chat?.id;
  const text=String(message?.text||"");
  if(chatId && /^\/start(?:@\w+)?(?:\s|$)/i.test(text)){
    await setTelegramChatId(chatId);
    try{await sendTelegram("✅ GULSIYA GOLD AI подключён. Буду присылать подтверждённые рыночные события XAUUSD. Это аналитические уведомления, не команды на вход.");}
    catch(error){console.error("Telegram welcome message failed",error);}
  }
  return Response.json({ok:true});
}
