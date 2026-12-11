import { analyze } from "@/lib/analysis";
import { addEvent } from "@/lib/state";
import { sendTelegram } from "@/lib/telegram";
const S=[
{id:"asia",name:"Азия",zone:"Asia/Tokyo",openHour:9,openMinute:0,reportHour:8,reportMinute:30},
{id:"london",name:"Лондон",zone:"Europe/London",openHour:8,openMinute:0,reportHour:7,reportMinute:30},
{id:"new-york",name:"Нью-Йорк",zone:"America/New_York",openHour:8,openMinute:20,reportHour:7,reportMinute:50}
];
const SECS={M1:60,M2:120,M3:180,M5:300,M15:900,M30:1800,H1:3600,H4:14400,D1:86400,W1:604800,MN1:2592000};
function parts(d,z){return Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:z,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(d).filter(x=>x.type!=="literal").map(x=>[x.type,Number(x.value)]));}
function offset(d,z){const p=parts(d,z);return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)-d.getTime();}
function localUtc(y,m,d,h,min,z){let t=Date.UTC(y,m-1,d,h,min,0);for(let i=0;i<2;i++)t=Date.UTC(y,m-1,d,h,min,0)-offset(new Date(t),z);return new Date(t);}
function nextTime(s,now){const p=parts(now,s.zone);let t=localUtc(p.year,p.month,p.day,s.reportHour,s.reportMinute,s.zone);if(t<=now){const n=new Date(Date.UTC(p.year,p.month-1,p.day+1));t=localUtc(n.getUTCFullYear(),n.getUTCMonth()+1,n.getUTCDate(),s.reportHour,s.reportMinute,s.zone);}return new Intl.DateTimeFormat("ru-RU",{timeZone:"Asia/Bishkek",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(t);}
function dateKey(s,now){const p=parts(now,s.zone);return [p.year,String(p.month).padStart(2,"0"),String(p.day).padStart(2,"0")].join("-");}
function inWindow(s,now){const p=parts(now,s.zone),m=p.hour*60+p.minute,t=s.reportHour*60+s.reportMinute;return m>=t&&m<t+3;}
function fresh(p,now){if(!p?.receivedAt)return false;const age=(now-Date.parse(p.receivedAt))/1000;return Number.isFinite(age)&&age>=0&&age<=(SECS[p.timeframe]||60)*3;}
function summary(state,now=new Date()){
 const latest=state?.latest||{},r={},f={};
 for(const tf of ["H4","H1","M30","M15","M5"]){if(latest[tf]){r[tf]=analyze(latest[tf],latest[tf]);f[tf]=fresh(latest[tf],now.getTime());}}
 const h=r.H1,m=r.M15,price=h?.price??m?.price??null,valid=Boolean(h&&m&&f.H1&&f.M15&&Number.isFinite(price));
 const atr=Number(h?.atr),range12=atr>0?atr*Math.sqrt(12):null,range24=atr>0?atr*Math.sqrt(24):null;
 const nearest=(arr,dir)=>(arr||[]).filter(x=>Number.isFinite(Number(x.price))&&(dir==="up"?Number(x.price)>price:Number(x.price)<price)).sort((a,b)=>Math.abs(Number(a.price)-price)-Math.abs(Number(b.price)-price))[0]||null;
 const res=nearest(h?.zones,"up"),sup=nearest(h?.zones,"down"),mode=h?.marketMode||"Нет данных",vol=h?.volatility||"не определена";
 const regime=!valid?"Недостаточно свежих данных":vol==="высокая"||mode==="Импульс"?"Повышенная вероятность импульса":mode==="Консолидация"||mode==="Затухание волатильности"?"Консолидация / сжатие":"Обычная активность";
 const bias=valid?(h.trend==="бычья"&&m.trend!=="медвежья"?"Преимущество покупателей":h.trend==="медвежья"&&m.trend!=="бычья"?"Преимущество продавцов":"Смешанная / не подтверждена"):"Не определяется";
 const updatedAt=Object.values(latest).map(x=>x?.receivedAt).filter(Boolean).sort().at(-1)||null;
 return {valid,price,updatedAt,regime,volatility:vol,mode,bias,range12,range24,atrH1:atr>0?atr:null,levels:{support:sup?.price??null,resistance:res?.price??null},trends:{H4:r.H4?.trend||"нет данных",H1:h?.trend||"нет данных",M15:m?.trend||"нет данных"},
 bull:res?"Дождаться закрытия H1 выше "+Number(res.price).toFixed(2)+" и ретеста сверху. Отмена — закрепление обратно ниже.":"Сопротивление не подтверждено; ждать обновления структуры.",
 bear:sup?"Дождаться закрытия H1 ниже "+Number(sup.price).toFixed(2)+" и ретеста снизу. Отмена — закрепление обратно выше.":"Поддержка не подтверждена; ждать обновления структуры.",
 macro:"Макрокалендарь пока не подключён. Непроверенные события и время публикаций не отображаются.",
 source:"Exness MT5 · закрытые свечи; swing-уровни расчётные, не биржевой стакан."};
}
export function getSessionOutlook(state,now=new Date()){return {updatedAt:new Date().toISOString(),timezone:"Asia/Bishkek",sessions:S.map(s=>({id:s.id,name:s.name,reportTimeBishkek:nextTime(s,now),opensAtLocal:String(s.openHour).padStart(2,"0")+":"+String(s.openMinute).padStart(2,"0"),timezone:s.zone})),market:summary(state,now)};}
export async function maybeSendSessionOutlook(state){
 const now=new Date(),s=S.find(x=>inWindow(x,now));if(!s)return {sent:false,reason:"outside_window"};
 if(!(state?.telegramChatId||process.env.TELEGRAM_CHAT_ID||process.env.TELEGRAM_CHAT_ID1)||!(process.env.TELEGRAM_BOT_TOKEN||process.env.TELEGRAM_BOT_TOKEN1))return {sent:false,reason:"telegram_not_configured"};
 const r=summary(state,now);if(!r.valid)return {sent:false,reason:"fresh_H1_M15_required"};
 const key="SESSION_OUTLOOK:"+s.id+":"+dateKey(s,now);if((state.sessionOutlookSent||[]).includes(key))return {sent:false,reason:"already_sent"};
 const msg=["🟡 GULSIYA AI · "+s.name.toUpperCase()+" SESSION OUTLOOK","Перед открытием · "+new Intl.DateTimeFormat("ru-RU",{timeZone:"Asia/Bishkek",dateStyle:"short",timeStyle:"short"}).format(now)+" Бишкек","XAUUSD: "+r.price,"Режим: "+r.regime,"Фон: "+r.bias,"H4 / H1 / M15: "+r.trends.H4+" / "+r.trends.H1+" / "+r.trends.M15,"Поддержка: "+(r.levels.support??"—")+" · Сопротивление: "+(r.levels.resistance??"—"),"Бычий сценарий: "+r.bull,"Медвежий сценарий: "+r.bear,"Амплитуда отдельно: 12ч ±$"+(r.range12?.toFixed(2)??"—")+" · 24ч ±$"+(r.range24?.toFixed(2)??"—")+" (ATR H1 × √N)","Фундаментальные новости: календарь не подключён, перепроверь перед сессией.","Источник: "+r.source,"План наблюдения, не команда BUY/SELL."].join("\n");
 try{await sendTelegram(msg);state.sessionOutlookSent=[...(state.sessionOutlookSent||[]),key].slice(-60);await addEvent({key,timeframe:"SESSION",type:"SESSION_OUTLOOK",label:s.name+" Session Outlook",price:r.price});return {sent:true,session:s.id};}catch(e){console.error("Session Outlook Telegram failed",e);return {sent:false,reason:"telegram_send_failed"};}
}
