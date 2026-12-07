export async function sendTelegram(text) {
  const token=process.env.TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN1;
  const chatId=process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_CHAT_ID1;
  if(!token || !chatId) return {sent:false,reason:"TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not configured"};
  const response=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chatId,text,disable_web_page_preview:true})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok || !result.ok) throw new Error(result.description || `Telegram HTTP ${response.status}`);
  return {sent:true};
}
