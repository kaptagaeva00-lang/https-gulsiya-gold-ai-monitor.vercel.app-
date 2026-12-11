import { getState, clearTelegramChatId } from "@/lib/state";

export async function sendTelegram(text, replyMarkup=null) {
  const token=process.env.TELEGRAM_BOT_TOKEN;
  if(!token) return {sent:false,reason:"TELEGRAM_BOT_TOKEN is not configured"};
  const state=await getState();
  const chatId=state.telegramChatId || process.env.TELEGRAM_CHAT_ID;
  if(!chatId) return {sent:false,reason:"Telegram chat is not registered; send /start to the bot"};
  const response=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({chat_id:chatId,text,disable_web_page_preview:true,...(replyMarkup?{reply_markup:replyMarkup}:{})})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok || !result.ok){const reason=result.description||`Telegram HTTP ${response.status}`;if(/bots? can.t send messages to bots|chat not found|user is deactivated|bot can.t initiate conversation/i.test(reason))await clearTelegramChatId();throw new Error(reason);}
  return {sent:true};
}
