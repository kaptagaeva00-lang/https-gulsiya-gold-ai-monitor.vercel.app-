import { getState } from "@/lib/state";
import { analyze } from "@/lib/analysis";
import { buildAllDojiLevels } from "@/lib/doji-levels";
export const dynamic="force-dynamic";
const TF_SECONDS={M1:60,M2:120,M3:180,M5:300,M15:900,M30:1800,H1:3600,H4:14400,D1:86400,W1:604800,MN1:2592000};
export async function GET(){
  const s=await getState(),now=Date.now();
  const reports={},feedStatus={};
  const dojiLevels=buildAllDojiLevels(s.latest||{});
  for(const [tf,p] of Object.entries(s.latest||{})){
    const receivedAt=p.receivedAt||s.lastReceived;
    const ageSeconds=receivedAt?Math.max(0,Math.floor((now-Date.parse(receivedAt))/1000)):null;
    const staleAfter=(TF_SECONDS[tf]||60)*3;
    const fresh=ageSeconds!==null&&ageSeconds<=staleAfter;
    const report=analyze(p);
    reports[tf]={...report,feedAgeSeconds:ageSeconds,feedFresh:fresh};
    feedStatus[tf]={fresh,ageSeconds,staleAfter};
  }
  const freshTimeframes=Object.entries(feedStatus).filter(([,v])=>v.fresh).map(([tf])=>tf);
  const staleTimeframes=Object.entries(feedStatus).filter(([,v])=>!v.fresh).map(([tf])=>tf);
  return Response.json({
    ok:freshTimeframes.length>0,
    packetCount:s.packetCount||0,
    lastReceived:s.lastReceived,
    timeframes:Object.keys(reports),
    freshTimeframes,
    staleTimeframes,
    feedStatus,
    reports,
    dojiLevels,
    events:(s.events||[]).filter(e=>!String(e.type||"").startsWith("LEVEL_")||/^LEVEL_(APPROACH|WICK_TOUCH|BODY_CROSS)/.test(String(e.type||""))).slice(0,30),
    persistence:s.persistence||"checking",
    persistenceWarning:s.persistence==="memory_only"?"Сохранение истории недоступно: хранилище временно приостановлено. Текущий поток MT5 принимается, но состояние может сбрасываться.":null,
    telegram:{registered:Boolean(s.telegramChatId)}
  });
}
