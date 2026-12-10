import { getState } from "@/lib/state";

export async function sendTelegram(text, replyMarkup=null) {
  const token=process.env.TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN1;
  if(!token) return {sent:false,reason:"TELEGRAM_BOT_TOKEN is not configured"};
  const state=await getState();
  const chatId=state.telegramChatId || process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_CHAT_ID1;
  if(!chatId) return {sent:false,reason:"Telegram chat is not registered; send /start to the bot"};
  const baseUrl=(process.env.NEXT_PUBLIC_MONITOR_URL || "https://gulsiya-gold-ai-monitor.vercel.app").replace(/\/$/, "");
  const keyboard=replyMarkup || {inline_keyboard:[[{text:"📊 Фундаментал сегодня",url:baseUrl+"/?tab=fundamental&section=today"},{text:"📰 Новости золота",url:baseUrl+"/?tab=fundamental&section=news"}],[{text:"⏳ До новостей",url:baseUrl+"/?tab=fundamental&section=before"},{text:"📈 После новостей",url:baseUrl+"/?tab=fundamental&section=after"}],[{text:"📅 Прогноз на месяц",url:baseUrl+"/?tab=fundamental&section=month"},{text:"⚖️ Фундаментал + техника",url:baseUrl+"/?tab=fundamental&section=confluence"}]]};
  const response=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({chat_id:chatId,text,disable_web_page_preview:true,reply_markup:keyboard})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok || !result.ok) throw new Error(result.description || `Telegram HTTP ${response.status}`);
  return {sent:true};
}
