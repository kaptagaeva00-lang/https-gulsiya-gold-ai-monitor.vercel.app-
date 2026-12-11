import { getState } from "@/lib/state";
export const dynamic="force-dynamic";
export async function GET(){
  const s=await getState();
  return Response.json({ok:true,telegram:{botConfigured:Boolean(process.env.TELEGRAM_BOT_TOKEN),webhookSecretConfigured:Boolean(process.env.TELEGRAM_WEBHOOK_SECRET),registered:Boolean(s.telegramChatId||process.env.TELEGRAM_CHAT_ID),source:s.telegramChatId?"telegram_start":"waiting_for_start",persistence:s.persistence||"memory_only"}});
}
