import { getState } from "@/lib/state";
import { analyze } from "@/lib/analysis";
export const dynamic="force-dynamic";
export async function GET(){
 const s=await getState();
 const reports=Object.fromEntries(Object.entries(s.latest||{}).map(([tf,p])=>[tf,analyze(p)]));
 return Response.json({ok:Object.keys(reports).length>0,packetCount:s.packetCount||0,lastReceived:s.lastReceived,timeframes:Object.keys(reports),reports,events:(s.events||[]).slice(0,30),persistence:s.persistence||"checking",telegram:{registered:Boolean(s.telegramChatId)}});
}
