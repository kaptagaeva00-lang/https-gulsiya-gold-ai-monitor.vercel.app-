import { setTelegramChatId, getState } from "@/lib/state";
import { sendTelegram } from "@/lib/telegram";
import { analyze } from "@/lib/analysis";
import { FIXED_LEVELS } from "@/lib/fixed-levels";
export const runtime="nodejs";

const MENU={inline_keyboard:[
 [{text:"Фундаментал сегодня",callback_data:"fund_today"},{text:"Новости золота",callback_data:"fund_news"}],
 [{text:"Прогноз до новости",callback_data:"fund_before"},{text:"Прогноз после новости",callback_data:"fund_after"}],
 [{text:"Прогноз на 30 дней",callback_data:"fund_30"}],
 [{text:"Фундаментал + техника",callback_data:"combined"},{text:"Режим рынка / скальпинг",callback_data:"regime"}],
 [{text:"Мультитаймфрейм",callback_data:"overview"},{text:"Мои уровни",callback_data:"levels"}],
 [{text:"Скопление ликвидности",callback_data:"crowd"}]
]};
const RESPONSES={
 fund_today:"ФУНДАМЕНТАЛЬНЫЙ АНАЛИЗ СЕГОДНЯ\nСбор и проверка новостной ленты ещё не подключены. До появления подтверждённых событий не формирую BUY/SELL-уклон и не показываю выдуманные новости. Время проекта: Бишкек, UTC+6.",
 fund_news:"НОВОСТИ, ВЛИЯЮЩИЕ НА ЗОЛОТО\nРаздел будет показывать подтверждённые заявления, решения ФРС, макропубликации и геополитические события с временем по Бишкеку и оценкой каналов влияния на XAUUSD. Сейчас новостной источник не подключён.",
 fund_before:"ПРОГНОЗ ДО НОВОСТЕЙ\nДля каждого события нужны подтверждённые дата/время, предыдущее значение и консенсус-прогноз. Технический снимок следует фиксировать за 10 минут до публикации. Сейчас календарные данные не загружены.",
 fund_after:"ПРОГНОЗ ПОСЛЕ НОВОСТЕЙ\nФактическое значение сравнивается с прогнозом и предыдущим; затем оцениваются реальная реакция XAUUSD, доллара и доходностей. Сейчас фактические данные не подключены.",
 fund_30:"ПРОГНОЗ НА 30 ДНЕЙ\nРаздел должен строить сценарии, а не обещать точную цену: NFP, CPI, PCE, FOMC, доходности, доллар и геополитические факторы. Сейчас подтверждённый макрокалендарь не загружен.",
 combined:"ФУНДАМЕНТАЛЬНЫЙ + ТЕХНИЧЕСКИЙ АНАЛИЗ\nСопоставление будет доступно после подключения новостного источника. При расхождении фундаментального и технического направлений система должна предупреждать о конфликте и ждать подтверждения стратегии.",
 crowd:"СКОПЛЕНИЕ ЛИКВИДНОСТИ\nDATA NOT AVAILABLE. Внешний снимок зон не получен. Эти данные обновляются примерно раз в 30 минут и могут задерживаться; MT5 не является источником этой карты."
};
async function answerCallback(id){
 const token=process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BOT_TOKEN1;
 if(!token||!id)return;
 await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({callback_query_id:id})}).catch(()=>{});
}
function marketOverview(s){
 const tfs=["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
 const rows=tfs.map(tf=>{const p=s.latest?.[tf];if(!p)return tf+": нет данных";const r=analyze(p);return tf+": "+r.price+" · "+r.marketMode+" · "+r.trend+" · ADX "+(r.adx?.value??"—")+" · ATR "+(r.atr??"—")+(r.smt&&r.smt!=="нет подтверждённой SMT"&&r.smt!=="недостаточно синхронных данных"?" · "+r.smt:"");});
 return "МУЛЬТИТАЙМФРЕЙМ\n"+rows.join("\n")+"\n\nОценки BUY/SELL являются расчётным score, не статистической вероятностью.";
}
function marketRegime(s){
 const tfs=["H4","H1","M15","M5","M1"];
 return "РЕЖИМ РЫНКА / СКАЛЬПИНГ\n"+tfs.map(tf=>{const p=s.latest?.[tf];if(!p)return tf+": нет данных";const r=analyze(p);return tf+": "+r.marketMode+"; "+r.scalpGuidance+"; sweep: "+(r.liquiditySweep?.label||"—");}).join("\n\n");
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
  const s=await getState(),key=String(callback.data||"");
  let response=RESPONSES[key]||"Выбери раздел в меню.";
  if(key==="overview")response=marketOverview(s);
  if(key==="regime")response=marketRegime(s);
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
