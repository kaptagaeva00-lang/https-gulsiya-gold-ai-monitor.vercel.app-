import { setTelegramChatId } from "@/lib/state";
import { sendTelegram } from "@/lib/telegram";
import { FIXED_LEVELS } from "@/lib/fixed-levels";
export const runtime="nodejs";

const MENU={inline_keyboard:[
 [{text:"Фундаментал сегодня",callback_data:"fund_today"},{text:"Новости золота",callback_data:"fund_news"}],
 [{text:"Прогноз до новости",callback_data:"fund_before"},{text:"Прогноз после новости",callback_data:"fund_after"}],
 [{text:"Прогноз на 30 дней",callback_data:"fund_30"}],
 [{text:"Фундаментал + техника",callback_data:"combined"},{text:"Режим рынка / скальпинг",callback_data:"regime"}],
 [{text:"Мультитаймфрейм",callback_data:"overview"},{text:"Мои уровни",callback_data:"levels"}],
 [{text:"Ликвидность",callback_data:"crowd"}]
]};
const RESPONSES={
 fund_today:"ФУНДАМЕНТАЛЬНЫЙ АНАЛИЗ СЕГОДНЯ\nСбор и проверка новостной ленты ещё не подключены. До появления подтверждённых событий не формирую BUY/SELL-уклон и не показываю выдуманные новости. Время проекта: Бишкек, UTC+6.",
 fund_news:"НОВОСТИ, ВЛИЯЮЩИЕ НА ЗОЛОТО\nРаздел будет показывать подтверждённые заявления, решения ФРС, макропубликации и геополитические события с временем по Бишкеку и оценкой каналов влияния на XAUUSD. Сейчас новостной источник не подключён.",
 fund_before:"ПРОГНОЗ ДО НОВОСТЕЙ\nДля каждого события нужны подтверждённые дата/время, предыдущее значение и консенсус-прогноз. Технический снимок следует фиксировать за 10 минут до публикации. Сейчас календарные данные не загружены.",
 fund_after:"ПРОГНОЗ ПОСЛЕ НОВОСТЕЙ\nФактическое значение сравнивается с прогнозом и предыдущим; затем оцениваются реальная реакция XAUUSD, доллара и доходностей. Сейчас фактические данные не подключены.",
 fund_30:"ПРОГНОЗ НА 30 ДНЕЙ\nРаздел должен строить сценарии, а не обещать точную цену: NFP, CPI, PCE, FOMC, доходности, доллар и геополитические факторы. Сейчас подтверждённый макрокалендарь не загружен.",
 combined:"ФУНДАМЕНТАЛЬНЫЙ + ТЕХНИЧЕСКИЙ АНАЛИЗ\nСопоставление будет доступно после подключения новостного источника. При расхождении фундаментального и технического направлений система должна предупреждать о конфликте и ждать подтверждения стратегии.",
 crowd:"ЛИКВИДНОСТЬ\nDATA NOT AVAILABLE. Внешний снимок зон не получен. Эти данные обновляются примерно раз в 30 минут и могут задерживаться; MT5 не является источником этой карты."
};
async function answerCallback(id){
 const token=process.env.TELEGRAM_BOT_TOKEN;
 if(!token||!id)return;
 await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({callback_query_id:id})}).catch(()=>{});
}
function dominance(r){const a=r?.adx||{},p=Number(a.plusDI),m=Number(a.minusDI);return Number.isFinite(p)&&Number.isFinite(m)?p>m?"покупатели преобладают":m>p?"продавцы преобладают":"баланс покупателей и продавцов":a.direction||"нет данных";}
async function getExnessData(){
 const base=(process.env.NEXT_PUBLIC_MONITOR_URL||(process.env.VERCEL_URL?"https://"+process.env.VERCEL_URL:"https://gulsiya-gold-ai-monitor.vercel.app")).replace(/\/$/,"");
 const response=await fetch(base+"/api/monitor",{cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error("EXNESS monitor HTTP "+response.status);
 return response.json();
}
function nearestLiquidityForTelegram(r){
 const price=Number(r?.price);if(!Number.isFinite(price))return null;
 const rows=[...(r?.levels?.above||[]).map(v=>({price:Number(v),side:"выше"})),...(r?.levels?.below||[]).map(v=>({price:Number(v),side:"ниже"})),...(r?.levels?.equalHighs||[]).map(v=>({price:Number(v.price),side:"выше"})),...(r?.levels?.equalLows||[]).map(v=>({price:Number(v.price),side:"ниже"}))].filter(x=>Number.isFinite(x.price)&&(x.side==="выше"?x.price>price:x.price<price));
 return rows.sort((a,b)=>Math.abs(a.price-price)-Math.abs(b.price-price))[0]||null;
}
function marketOverview(data){
 const tfs=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"],reports=data?.reports||{};
 const rows=tfs.map(tf=>{
  const r=reports[tf];if(!r||r.status!=="ok")return tf+": нет свежих данных";
  const liq=nearestLiquidityForTelegram(r),smt=/^SMT (BUY|SELL)$/.test(String(r.smt||""))?r.smt:null;
  const stoch=r.stochasticDivergence==="бычья"?"Stochastic BUY":r.stochasticDivergence==="медвежья"?"Stochastic SELL":null;
  const parts=[tf+": "+r.price+" · "+(r.marketMode||"режим не определён"),"BUY "+(r.probability?.buy??"—")+"% / SELL "+(r.probability?.sell??"—")+"%",r.trend||"структура не определена","структура "+(r.structure||r.swings?.label||"—"),"импульс "+(r.impulse?.direction?r.impulse.direction+" "+r.impulse.state:"нет нового"),"волатильность "+(r.volatility||"—"),"ближайшая ликвидность "+(liq?liq.price+" "+liq.side:"—")];
  if(smt)parts.push(smt);if(stoch)parts.push(stoch);
  return parts.join(" · ");
 });
 return "МУЛЬТИТАЙМФРЕЙМ · EXNESS MT5\n"+rows.join("\n")+"\n\nBUY/SELL — расчётная оценка по доступным данным.";
}
function marketRegime(data){
 const reports=data?.reports||{},groups=[["SCALPING",["M1","M2","M3","M5"]],["INTRADAY",["M15","M30","H1"]],["SWING",["H4","D1","W1","MN1"]]];
 return "РЕЖИМ РЫНКА · EXNESS MT5\n"+groups.map(([name,tfs])=>name+"\n"+tfs.map(tf=>{const r=reports[tf];return tf+": "+(r?.marketMode||"нет данных")+" · ADX "+(r?.trendStrength||"—")+" · "+dominance(r)+" · ATR "+(r?.atrStrength||"—")+" · волатильность "+(r?.volatility||"—")+" · импульс "+(r?.impulse?.direction?r.impulse.direction+" "+r.impulse.state:"нет нового");}).join("\n")).join("\n\n");
}
function liquidityText(data){
 const x=data?.liquidity||{},reports=data?.reports||{},tfs=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
 const refs=["PDH/PDL "+(x.PDH??"—")+"/"+(x.PDL??"—"),"PWH/PWL "+(x.PWH??"—")+"/"+(x.PWL??"—"),"PMH/PML "+(x.PMH??"—")+"/"+(x.PML??"—"),"Asia H/L "+(x.asia?.high??"—")+"/"+(x.asia?.low??"—"),"London H/L "+(x.london?.high??"—")+"/"+(x.london?.low??"—"),"New York H/L "+(x.newYork?.high??"—")+"/"+(x.newYork?.low??"—")];
 const rows=tfs.map(tf=>{const r=reports[tf],p=x.pocByTf?.[tf];return tf+": BSL "+(r?.levels?.above?.slice(-2).join("/")||"—")+" · SSL "+(r?.levels?.below?.slice(-2).join("/")||"—")+" · EQH "+(r?.levels?.equalHighs?.map(v=>v.price).join("/")||"—")+" · EQL "+(r?.levels?.equalLows?.map(v=>v.price).join("/")||"—")+" · POC~ "+(p?.price??"—");});
 return "КАРТА ЛИКВИДНОСТИ · EXNESS MT5\n"+refs.join("\n")+"\n\n"+rows.join("\n")+"\n\nBSL/SSL, swing, EQH/EQL и IDM — технические зоны вероятной ликвидности. Реальные стопы других участников и стакан Exness не передаёт.";
}

function levelsText(){
 return "ФИКСИРОВАННЫЕ УРОВНИ XAUUSD\n"+Object.entries(FIXED_LEVELS).map(([tf,levels])=>tf+": "+levels.map(x=>x.toFixed(2)).join(", ")).join("\n")+"\n\nПриближение: $3. Касание фитилём и закрытие свечи — разные события.";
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
  let response=RESPONSES[key]||"Выбери раздел в меню.";
  if(["overview","regime","crowd"].includes(key)){
   try{const data=await getExnessData();if(key==="overview")response=marketOverview(data);else if(key==="regime")response=marketRegime(data);else response=liquidityText(data);}
   catch(error){response="Не удалось получить свежие данные EXNESS MT5: "+(error.message||"ошибка источника")+". Попробуй позже.";}
  }
  if(key==="levels")response=levelsText();
  try{await sendTelegram(response,MENU)}catch(e){console.error("Telegram callback response failed",e)}
  return Response.json({ok:true});
 }
 const text=String(message?.text||"");
 if(chatId&&/^\/(?:start|menu)(?:@\w+)?(?:\s|$)/i.test(text)){
  try{await sendTelegram("GULSIYA GOLD AI\nВыбери нужный модуль. Время: Бишкек (UTC+6). Аналитика не открывает сделки автоматически.",MENU)}
  catch(error){console.error("Telegram welcome message failed",error)}
 }
 return Response.json({ok:true});
}
