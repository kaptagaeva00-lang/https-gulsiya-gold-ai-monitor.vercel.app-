import { getState } from "@/lib/state";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(){
  const s=await getState();
  return Response.json({
    ok:true,
    telegram:{
      botConfigured:Boolean(process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BOT_TOKEN1),
      webhookSecretConfigured:Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),
      registered:Boolean(s.telegramChatId||process.env.TELEGRAM_CHAT_ID||process.env.TELEGRAM_CHAT_ID1),
      source:s.telegramChatId?"telegram_start":"waiting_for_start",
      events:(s.events||[]).slice(0,30),
      checkedAt:new Date().toISOString()
    }
  },{headers:{"Cache-Control":"no-store"}});
}
