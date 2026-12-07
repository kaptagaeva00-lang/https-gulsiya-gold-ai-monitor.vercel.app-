import { saveFeed, getState, addEvent } from "@/lib/state";
import { analyze } from "@/lib/analysis";
import { sendTelegram } from "@/lib/telegram";
export const runtime = "nodejs";
export async function POST(request) {
  const expected=process.env.MT5_INGEST_SECRET;
  const supplied=request.headers.get("x-monitor-key");
  if(!expected || !supplied || supplied!==expected) return Response.json({ok:false,error:"Unauthorized"},{status:401});
  let payload;
  try { payload=await request.json(); } catch { return Response.json({ok:false,error:"Invalid JSON"},{status:400}); }
  if(!payload || !payload.timeframe || !Array.isArray(payload.gold) || !Array.isArray(payload.silver)) return Response.json({ok:false,error:"Expected timeframe, gold[] and silver[]"},{status:422});
  const state=saveFeed(payload);
  const report=analyze(payload,state.latest[payload.timeframe]?.silver ? state.latest[payload.timeframe] : null);
  addEvent({timeframe:payload.timeframe,price:report.price,structure:report.structure});
  let telegram={sent:false};
  if(payload.notify===true && report.price) {
    const msg=[`🥇 GULSIYA GOLD MONITOR · ${payload.timeframe}`,`XAUUSD: ${report.price}`,`Структура: ${report.structure}`,`Тренд: ${report.trend}`,`Режим: ${report.consolidation}`,`ATR(14): ${report.atr}`,`Stochastic: ${report.stochastic?report.stochastic.k+"/"+report.stochastic.d:"н/д"}`,`Уровни сопротивления: ${report.levels?.resistance?.join(", ")||"н/д"}`,`Уровни поддержки: ${report.levels?.support?.join(", ")||"н/д"}`,`SMT: ${report.smt}`, "Только аналитика. Не является командой на вход."].join("\n");
    try { telegram=await sendTelegram(msg); } catch(e) { telegram={sent:false,error:e.message}; }
  }
  return Response.json({ok:true,received:true,timeframe:payload.timeframe,report,telegram,packetCount:state.packetCount});
}
export async function GET() {
  const s=getState();
  return Response.json({ok:true,packetCount:s.packetCount,lastReceived:s.lastReceived,timeframes:Object.keys(s.latest),latest:Object.fromEntries(Object.entries(s.latest).map(([k,v])=>[k,{goldBars:v.gold?.length||0,silverBars:v.silver?.length||0,notify:v.notify}]))});
}
