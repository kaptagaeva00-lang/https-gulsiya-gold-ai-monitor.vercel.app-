import { setTelegramChatId } from "@/lib/state";
import { sendTelegram } from "@/lib/telegram";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const BASE=()=> (process.env.NEXT_PUBLIC_MONITOR_URL||"https://exness-new-gulsiya.vercel.app").replace(/\/$/,"");
const SITE=(tab)=>BASE()+"/?tab="+encodeURIComponent(tab);
const MENU={inline_keyboard:[
 [{text:"📊 Общий обзор",callback_data:"overview"},{text:"🌡 Фаза рынка",callback_data:"phase"}],
 [{text:"🧭 Аналитика MTF",callback_data:"analysis"},{text:"🏗 Структура",callback_data:"structure"}],
 [{text:"🎯 Скальпинг",callback_data:"scalp"},{text:"📈 Intraday",callback_data:"intraday"}],
 [{text:"🗓 Swing",callback_data:"swing"},{text:"💧 Ликвидность",callback_data:"liquidity"}],
 [{text:"🧱 HTF Levels",callback_data:"htf"},{text:"📍 Daily Levels",callback_data:"daily"}],
 [{text:"🌏 Торговые сессии",callback_data:"sessions"},{text:"📰 Новости золота",callback_data:"news"}],
 [{text:"💵 Фундаментал",callback_data:"fundamental"},{text:"🔔 Уведомления",callback_data:"alerts"}],
 [{text:"🌐 Открыть монитор",url:SITE("overview")}]
]};
const TF=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const fmt=(v,d=2)=>Number.isFinite(Number(v))?Number(v).toFixed(d):"—";
const good=r=>r&&r.status==="ok";
function reportLine(tf,r){
 if(!good(r))return tf+": нет актуальных данных";
 return tf+" · "+fmt(r.price,3)+" · "+(r.swings?.trend||r.trend||"структура не определена")+" · BUY "+(r.probability?.buy??"—")+"% / SELL "+(r.probability?.sell??"—")+"% · ADX "+(r.adx?.strength||"—")+" · ATR "+(r.atrState||"—");
}
async function getMonitor(){
 const response=await fetch(BASE()+"/api/biquote-monitor",{cache:"no-store",signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error("Монитор временно не получил данные ("+response.status+")");
 const data=await response.json();
 if(!data?.reports)throw new Error("Нет отчётов таймфреймов");
 return data;
}
function contextText(d){
 const r=d.reports||{},higher=["MN1","W1","D1","H4","H1"].filter(tf=>good(r[tf]));
 const lower=["M15","M5","M3","M2","M1"].filter(tf=>good(r[tf]));
 const buyHigher=higher.length?higher.reduce((s,tf)=>s+(r[tf].probability?.buy??50),0)/higher.length:50;
 const buyLower=lower.length?lower.reduce((s,tf)=>s+(r[tf].probability?.buy??50),0)/lower.length:50;
 const align=buyHigher>=58&&buyLower>=58?"Старшие и младшие ТФ преимущественно BUY":buyHigher<=42&&buyLower<=42?"Старшие и младшие ТФ преимущественно SELL":(buyHigher>=58&&buyLower<=42)||(buyHigher<=42&&buyLower>=58)?"Расхождение старших и младших ТФ":"Единого направления пока нет";
 const h4=r.H4,h1=r.H1,base=good(h4)?h4:good(h1)?h1:null;
 const mode=base?.marketMode||"Недостаточно данных";
 const direction=base?.swings?.trend||base?.trend||"не определено";
 const phase=base?.marketPhase||mode;
 const advice=mode==="Консолидация"?"Ждать реакцию у границ диапазона; середину не торговать.":mode==="Импульс"?"Не догонять свечу; ждать откат и подтверждение.":mode==="Затухание волатильности"?"Ждать подтверждённого выхода и ретеста.":direction==="бычья"?"Приоритет BUY после отката к рабочей зоне и подтверждения.":direction==="медвежья"?"Приоритет SELL после отката к рабочей зоне и подтверждения.":"Направление неясно: ждать подтверждения.";
 return "ОБЩИЙ ОБЗОР XAUUSD\nЦена: "+fmt(d.price,3)+"\nФаза/режим H4: "+phase+" / "+mode+"\nСтруктура: "+direction+"\nСогласование MTF: "+align+"\nСтаршие BUY score: "+Math.round(buyHigher)+"% · младшие: "+Math.round(buyLower)+"%\nПлан: "+advice+"\n\nИсточник: Biquote · данные сайта мониторинга.";
}
function phaseText(d){
 const rows=["H4","H1","M15","M5"].filter(tf=>good(d.reports?.[tf])).map(tf=>{const r=d.reports[tf];return tf+": "+(r.marketMode||"—")+" · "+(r.marketPhase||"фаза не определена")+" · "+(r.volatilityChange||"волатильность —")});
 return "ФАЗА РЫНКА\n"+(rows.join("\n")||"Нет актуальных данных")+
 "\n\nКонсолидация — работа только у подтверждённых границ.\nИмпульс — не догонять движение.\nСжатие — ждать закрытия за границей и ретеста.\nТренд — искать откат по направлению структуры.";
}
function analysisText(d){
 return "МУЛЬТИТАЙМФРЕЙМ · XAUUSD\n"+TF.map(tf=>reportLine(tf,d.reports?.[tf])).join("\n")+
 "\n\nПроценты BUY/SELL — технический score, не статистическая вероятность.";
}
function structureText(d){
 return "СТРУКТУРА РЫНКА\n"+["W1","D1","H4","H1","M15","M5","M1"].map(tf=>{
 const r=d.reports?.[tf];if(!good(r))return tf+": нет данных";
 const s=r.swings||{},ote=r.ote;
 return tf+" · "+(s.trend||"не определена")+"\nHH "+fmt(s.hh,3)+" · HL "+fmt(s.hl,3)+" · LH "+fmt(s.lh,3)+" · LL "+fmt(s.ll,3)+"\nBOS: "+(s.bos||"—")+" · CHoCH: "+(s.choch||"—")+"\nЦена: "+fmt(r.price,3)+" · OTE "+(ote?fmt(ote.low,3)+"–"+fmt(ote.high,3)+" "+ote.direction:"не рассчитана")+" · IDM: "+(s.idm?fmt(s.idm,3):"не определена");
 }).join("\n\n")+
 "\n\nOTE — рабочая зона отката, не сигнал сама по себе. Нужны подтверждение и последовательность старшего/младшего ТФ.";
}
function horizonText(d,group){
 const tfs=group==="scalp"?["M1","M2","M3","M5","M15"]:group==="intraday"?["M15","M30","H1","H4"]:["H4","D1","W1","MN1"];
 return group.toUpperCase()+"\n"+tfs.map(tf=>reportLine(tf,d.reports?.[tf])).join("\n")+
 "\n\nПлан: "+(group==="scalp"?"Старший контекст M15/H1 → рабочая зона M5/M3 → триггер M1/M2. Не входить без закрытого подтверждения.":group==="intraday"?"Контекст H4/H1 → зона M30/M15 → подтверждение младшего ТФ.":"Контекст W1/D1 → зона H4/H1 → подтверждение входа. Не смешивать таймфреймы.");
}
function liquidityText(d){
 return "ЛИКВИДНОСТЬ XAUUSD\n"+["H4","H1","M15","M5","M1"].map(tf=>{const r=d.reports?.[tf];if(!good(r))return tf+": нет данных";const l=r.levels||{};return tf+" · сверху: "+(l.above||[]).slice(0,3).map(x=>fmt(x,3)).join(", ")+" · снизу: "+(l.below||[]).slice(0,3).map(x=>fmt(x,3)).join(", ")+"\n"+(r.liquiditySweep?.label||"Sweep не обнаружен")+(r.internalLiquidity?" · "+r.internalLiquidity:"")}).join("\n\n")+
 "\n\nSwing high/low — ценовые ориентиры, не реальные заявки или гарантированные стопы.";
}
function htfText(d){
 const levels=d.levels||{},price=Number(d.price);
 return "HTF LEVELS · ФИКСИРОВАННЫЕ УРОВНИ\n"+["H1","H4","D1","W1","MN1"].map(tf=>{
 const a=levels[tf]||[],above=a.filter(x=>x>=price).sort((x,y)=>x-y)[0],below=a.filter(x=>x<=price).sort((x,y)=>y-x)[0];
 return tf+": ближайший сверху "+fmt(above,2)+" · снизу "+fmt(below,2);
 }).join("\n")+
 "\n\nЭто твои сохранённые фиксированные уровни. Daily reference levels находятся в отдельном разделе.";
}
function dailyText(d){
 const x=d.referenceLevels||{};
 return "DAILY LEVELS\nPDH: "+fmt(x.PDH,3)+" · PDL: "+fmt(x.PDL,3)+" · PDC: "+fmt(x.PDClose,3)+"\nPWH: "+fmt(x.PWH,3)+" · PWL: "+fmt(x.PWL,3)+" · прошлое закрытие W1: "+fmt(x.PWClose,3)+"\nDaily Open: "+fmt(x.dailyOpen,3)+" · Gap: "+fmt(x.dailyGap,3)+" ("+(x.dailyGapState||"—")+")\nAsia High: "+fmt(x.asiaHigh,3)+" · "+(x.asiaHighState||"—")+"\nAsia Low: "+fmt(x.asiaLow,3)+" · "+(x.asiaLowState||"—")+"\nДата азиатского диапазона: "+(x.asiaDate||"—");
}
function sessionText(){
 const now=new Date(),parts=(tz)=>new Intl.DateTimeFormat("en-GB",{timeZone:tz,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now);
 const clock=(tz)=>{const p=parts(tz).split(":").map(Number);return p[0]*60+p[1]};
 const is=(v,a,b)=>v>=a&&v<b;
 const asia=clock("Asia/Tokyo"),lon=clock("Europe/London"),ny=clock("America/New_York");
 return "ТОРГОВЫЕ СЕССИИ · ВРЕМЯ БИШКЕК UTC+6\nАзия (Токио): "+parts("Asia/Tokyo")+" · "+(is(asia,540,1080)?"идёт":"не идёт")+"\nЛондон: "+parts("Europe/London")+" · "+(is(lon,420,960)?"идёт":"не идёт")+"\nНью-Йорк: "+parts("America/New_York")+" · "+(is(ny,480,1020)?"идёт":"не идёт")+"\n\nHigh/Low завершённой сессии берём только после её фактического закрытия. Kill Zone не равна всей торговой сессии.";
}
function newsText(d){
 const items=(d.news?.items||[]).slice(0,6);
 if(!items.length)return "НОВОСТИ ЗОЛОТА\nПодтверждённые новости сейчас не получены от Biquote. Не подменяю ленту выдуманными заголовками.";
 return "НОВОСТИ ЗОЛОТА\n"+items.map(x=>"• "+(x.title||x.headline||"Новость")+(x.publishedAt?" · "+x.publishedAt:"")+"\n"+String(x.description||"").slice(0,240)).join("\n\n");
}
function fundamentalText(d){
 const items=(d.calendar?.items||[]).slice(0,8);
 if(!items.length)return "ФУНДАМЕНТАЛЬНЫЙ АНАЛИЗ\nКалендарь важных событий не получен. Не показываю неподтверждённые прогнозы и фактические значения.";
 return "ФУНДАМЕНТАЛ · USD / GOLD\n"+items.map(x=>"• "+(x.name||"Событие")+" · "+(x.time||x.date||"время —")+"\nФакт "+(x.actual??"—")+" · прогноз "+(x.forecast??"—")+" · предыдущее "+(x.previous??"—")+"\n"+(x.goldImpact||"Влияние ещё не определено")).join("\n\n");
}
function alertsText(d){
 const last=d.fetchedAt?new Date(d.fetchedAt).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}):"—";
 return "УВЕДОМЛЕНИЯ И СОСТОЯНИЕ ДАННЫХ\nКотировка: "+(d.quoteFresh?"актуальная":"нет подтверждения свежести")+" · "+fmt(d.price,3)+"\nТаймфреймы с данными: "+(d.readyTimeframes||[]).join(", ")+"\nБез данных: "+(d.missingTimeframes||[]).join(", ")+"\nНовости: "+(d.news?.ok?"источник отвечает":"нет данных")+" · календарь: "+(d.calendar?.ok?"источник отвечает":"нет данных")+"\nОбновлено: "+last+" (Бишкек)\n\nАвтоматические push-алерты по всем событиям включаются отдельно; этот экран показывает текущую диагностику.";
}
const BUILDERS={overview:contextText,phase:phaseText,analysis:analysisText,structure:structureText,scalp:d=>horizonText(d,"scalp"),intraday:d=>horizonText(d,"intraday"),swing:d=>horizonText(d,"swing"),liquidity:liquidityText,htf:htfText,daily:dailyText,sessions:sessionText,news:newsText,fundamental:fundamentalText,alerts:alertsText};
const TITLES={overview:"Общий обзор",phase:"Фаза рынка",analysis:"Мультитаймфрейм",structure:"Структура",scalp:"Скальпинг",intraday:"Intraday",swing:"Swing",liquidity:"Ликвидность",htf:"HTF Levels",daily:"Daily Levels",sessions:"Торговые сессии",news:"Новости золота",fundamental:"Фундаментальный анализ",alerts:"Уведомления"};
async function answerCallback(id){const token=process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BOT_TOKEN1;if(token&&id)await fetch("https://api.telegram.org/bot"+token+"/answerCallbackQuery",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({callback_query_id:id})}).catch(()=>{});}
async function deliver(key){
 const build=BUILDERS[key];if(!build)return "Выбери раздел в меню.";
 try{const d=await getMonitor();return build(d);}catch(e){return TITLES[key]+"\n"+e.message+"\nОткрой монитор сайта для проверки источника данных.";}
}
export async function POST(request){
 const expected=process.env.TELEGRAM_WEBHOOK_SECRET,supplied=request.headers.get("x-telegram-bot-api-secret-token");
 if(!expected||!supplied||supplied!==expected)return Response.json({ok:false},{status:401});
 let update;try{update=await request.json()}catch{return Response.json({ok:false},{status:400})}
 const message=update?.message||update?.edited_message,callback=update?.callback_query;
 const chatId=message?.chat?.id||callback?.message?.chat?.id;
 if(chatId)await setTelegramChatId(chatId);
 if(callback){
  await answerCallback(callback.id);
  const key=String(callback.data||"");
  const reply=await deliver(key);
  try{await sendTelegram(reply,MENU)}catch(e){console.error("Telegram callback response failed",e)}
  return Response.json({ok:true});
 }
 const incoming=String(message?.text||"").trim();
 if(chatId&&/^\/(?:start|menu|help)(?:@\w+)?(?:\s|$)/i.test(incoming)){
  try{await sendTelegram("GULSIYA PROFESSIONAL MARKET MONITOR\nВыбери модуль. Все разделы используют данные сайта Biquote и единые расчёты. Время отображается по Бишкеку UTC+6.",MENU)}
  catch(e){console.error("Telegram welcome failed",e)}
 }
 return Response.json({ok:true});
}
