import { getState } from "@/lib/state";
import { analyze } from "@/lib/analysis";
export const dynamic="force-dynamic";
export async function GET() {
  const s=getState();
  const reports=Object.fromEntries(Object.entries(s.latest).map(([tf,p])=>[tf,analyze(p)]));
  return Response.json({ok:true,packetCount:s.packetCount,lastReceived:s.lastReceived,timeframes:Object.keys(s.latest),reports,events:s.events.slice(0,20)});
}
