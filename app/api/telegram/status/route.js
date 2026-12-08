import { getState } from "@/lib/state";
export const dynamic="force-dynamic";
export async function GET(){
  const s=await getState();
  return Response.json({ok:true,telegram:{registered:Boolean(s.telegramChatId),source:s.telegramChatId?"telegram_start":"waiting_for_start"}});
}
