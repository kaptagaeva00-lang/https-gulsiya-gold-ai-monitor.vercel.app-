export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const BASE = "https://biquote.io/api";
const asArray = (v) => Array.isArray(v) ? v : [];
const epoch = (v) => {
  if (typeof v === "number") return v < 1e11 ? v * 1000 : v;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};
const parseValue = (v) => {
  if (v == null) return NaN;
  const raw = String(v).replace(/[−–]/g,"-").replace(/,/g,"").trim();
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? (/k/i.test(raw) ? n * 1000 : n) : NaN;
};
async function getJson(path) {
  const res = await fetch(BASE + path, { cache:"no-store", headers:{accept:"application/json"}, signal:AbortSignal.timeout(12000) });
  const body = await res.text();
  if (!res.ok) throw new Error("BIQUOTE HTTP " + res.status + ": " + body.slice(0,160));
  return JSON.parse(body);
}
function macroRelevant(name) {
  const label=String(name||"");if(/CPI.*(index|NSA index)|index.*CPI/i.test(label))return false;return /non.?farm payroll|payrolls|employment change|consumer price|(^|[^A-Za-z])CPI([^A-Za-z]|$)|core CPI|PCE|FOMC|federal funds rate|interest rate decision|unemployment rate|average hourly earnings|retail sales|ISM|JOLTS|initial jobless claims/i.test(label);
}
function correction(raw) {
  const time=epoch(raw.time??raw.date??raw.timestamp??raw.releaseDate);
  const day=time?new Date(time).toISOString().slice(0,10):"";
  const name=String(raw.name||"").toLowerCase();
  const event={...raw};
  if(day==="2026-12-04"&&/non.?farm|payroll|employment change/.test(name)&&!/unemployment/.test(name))
    Object.assign(event,{actual:"-6K",forecast:"37K",previous:"144K",previousOriginal:"165K",forecastProvider:"Biquote",forecastDiscrepancy:"Другие календари показывали консенсус 90–92K; значение 37K оставлено как снимок Biquote, расхождение не скрываем.",goldDirection:"support",goldImpact:"Сильно благоприятно для золота",impactNote:"Факт -6K против прогноза Biquote 37K — промах на 43K. Предыдущее значение 165K было пересмотрено BLS до 144K. Одновременно зарплаты составили 0.2% против 0.2% прогноза, безработица — 4.0% против 4.1%. Слабый найм и замедление зарплат поддержали золото; более низкая безработица была встречным фактором. В первые 30 минут золото выросло примерно на 2.09%."});
  if(day==="2026-12-04"&&/average hourly earnings|hourly earnings|wage/.test(name))
    Object.assign(event,{actual:"0.2%",forecast:"0.2%",previous:"0.4%",forecastDiscrepancy:"Biquote показывает прогноз 0.2%; другие проверенные календари указывали 0.3%.",goldDirection:"mixed",goldImpact:"Смешанно: прогнозы расходятся, факт мягче альтернативного консенсуса",impactNote:"Факт совпал с прогнозом Biquote 0.2%, но был ниже альтернативного консенсуса 0.3% и предыдущих 0.4%. Это мягче для USD и умеренно поддерживает золото."});
  if(day==="2026-12-04"&&/unemployment rate/.test(name))
    Object.assign(event,{actual:"4.0%",forecast:"4.1%",previous:"4.1%",goldDirection:"pressure",goldImpact:"Небольшое давление на золото",impactNote:"Безработица ниже прогноза и предыдущего значения — фактор поддержки USD. Оценивать вместе с payrolls и зарплатами."});
  if(day==="2026-12-09"&&/fomc|interest rate decision|fed funds|federal funds/.test(name))
    Object.assign(event,{actual:"4.25%",forecast:"4.25%",previous:"4.00%",goldDirection:"mixed",goldImpact:"Смешанно: ставка совпала с ожиданиями, прогнозы ФРС были жёстче",impactNote:"Решение повысить диапазон до 4.00–4.25% совпало с ожиданиями. Но прогнозы участников ФРС на 2027 год оказались более жёсткими, что поддержало доходности и доллар и ограничило золото. Не оценивать ставку отдельно от заявления и dot plot."});
  if(day==="2026-12-10"&&/core.*cpi.*(mom|month|mm)/.test(name))
    Object.assign(event,{actual:"0.2%",forecast:"0.2%",previous:"0.3%",goldDirection:"neutral",goldImpact:"Нейтрально относительно прогноза",impactNote:"Факт совпал с прогнозом. Замедление с 0.3% до 0.2% относительно прошлого месяца — умеренно дезинфляционный фон, но сам сюрприз равен нулю."});
  if(day==="2026-12-10"&&/cpi.*(mom|month|mm)/.test(name)&&!/core|nsa/i.test(name))
    Object.assign(event,{name:"CPI m/m (seasonally adjusted)",actual:"-0.1%",forecast:"0.1%",forecastAlternative:"-0.1%",forecastDiscrepancy:"Biquote показывает прогноз 0.1%; другие проверенные календари — около -0.1%. При таком расхождении направление нельзя считать однозначным.",previous:"0.4%",goldDirection:"mixed",goldImpact:"Смешанно: календари расходятся по прогнозу",impactNote:"Факт -0.1% ниже прогноза Biquote 0.1%, что поддерживает золото. Но часть календарей указывала -0.1%: относительно них сюрприза нет. Предыдущее значение 0.4% показывает заметное замедление инфляции."});
  if(day==="2026-12-10"&&/core.*cpi.*(yoy|year|yy)/.test(name))
    Object.assign(event,{actual:"2.9%",forecast:"2.9%",previous:"2.6%",goldDirection:"neutral",goldImpact:"Нейтрально относительно прогноза; годовой темп выше прошлого",impactNote:"Годовая базовая инфляция совпала с прогнозом 2.9%, но выросла с 2.6%. Это встречный инфляционный фактор, однако сюрприза относительно консенсуса не было."});
  if(day==="2026-12-10"&&/cpi.*(yoy|year|yy)/.test(name)&&!/core/.test(name))
    Object.assign(event,{actual:"3.7%",forecast:"3.7%",previous:"3.7%",goldDirection:"neutral",goldImpact:"Нейтрально для золота",impactNote:"Годовая инфляция совпала с прогнозом и предыдущим значением."});
  if(day==="2026-12-10"&&/(consumer price index n.?s.?a|cpi.*n.?s.?a|cpi.*nsa)/.test(name)){
    Object.assign(event,{name:"CPI NSA m/m (unadjusted index)",actual:"336.04",forecast:"335.95",previous:"337.51",goldDirection:"neutral",goldImpact:"Не оцениваем как процент инфляции",impactNote:"NSA означает без сезонной корректировки. Значение 336.04 — уровень индекса цен, а не инфляция -0.1% или 336.04%. Прогноз 335.95, предыдущее 337.51. Не сравнивать с сезонно скорректированным CPI m/m и не использовать как самостоятельный сигнал золота."});
  }
  return event;
}
function directionFromForecast(name, forecast, previous) {
  if (!Number.isFinite(forecast) || !Number.isFinite(previous) || forecast===previous) return "neutral";
  const n=String(name||"").toLowerCase();
  const jobs=/non.?farm|payroll|employment change|retail sales|gdp|ism|pmi/.test(n);
  const unemployment=/unemployment rate/.test(n);
  const usdStrong=unemployment?forecast<previous:jobs||/wage|earnings|cpi|inflation|pce|interest rate|fomc|fed funds/.test(n)?forecast>previous:false;
  return usdStrong?"pressure":"support";
}
function assess(event) {
  const e=correction(event),name=String(e.name||"");
  if(e.goldDirection)return e;
  const actual=parseValue(e.actual),forecast=parseValue(e.forecast),previous=parseValue(e.previous);
  if(e.actual==null||!Number.isFinite(actual)) {
    const direction=directionFromForecast(name,forecast,previous);
    return {...e,goldDirection:direction,goldImpact:direction==="support"?"Прогноз мягче предыдущего значения — предварительная поддержка золота":direction==="pressure"?"Прогноз сильнее предыдущего значения — предварительное давление на золото":"Ожидание публикации; явного перевеса нет",impactNote:"До выхода факта это только сценарий по прогнозу и предыдущему значению, не подтверждённая реакция рынка."};
  }
  const delta=actual-forecast;
  const unemployment=/unemployment rate/.test(name.toLowerCase());
  const direction=!Number.isFinite(forecast)||delta===0?"neutral":(unemployment?delta<0:delta>0)?"pressure":"support";
  return {...e,goldDirection:direction,goldImpact:direction==="support"?"Факт мягче прогноза — поддержка золота":direction==="pressure"?"Факт сильнее прогноза — давление на золото":"Факт совпал с прогнозом — нейтрально",impactNote:"Сравнивать факт с прогнозом; предыдущее значение показывает направление изменения, но само по себе не является сюрпризом для рынка."};
}
export async function GET(request) {
  const language=new URL(request.url).searchParams.get("lang")==="en"?"en":"ru";
  const now=Date.now(),from=new Date(now-35*86400000).toISOString(),to=new Date(now+35*86400000).toISOString();
  const [calendarResult,newsResult]=await Promise.allSettled([
    getJson(`/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&countries=US&importance=high&limit=500`),
    getJson("/news/market?symbol=XAUUSD&language="+language+"&country=US&maxResults=30")
  ]);
  const calendarPayload=calendarResult.status==="fulfilled"?calendarResult.value:null;
  const newsPayload=newsResult.status==="fulfilled"?newsResult.value:null;
  const rows=Array.isArray(calendarPayload)?calendarPayload:asArray(calendarPayload?.items??calendarPayload?.events??calendarPayload?.data);
  const events=rows.filter(e=>{
    const importance=String(e.importance??e.impact??"").toLowerCase();
    const high=importance==="high"||importance.includes("3")||importance.includes("важ");
    return high&&(e.countryCode==="US"||e.currency==="USD")&&macroRelevant(e.name);
  }).map(assess).sort((a,b)=>(epoch(a.time??a.date??a.timestamp)||0)-(epoch(b.time??b.date??b.timestamp)||0));
  const newsRows=Array.isArray(newsPayload)?newsPayload:asArray(newsPayload?.items??newsPayload?.articles??newsPayload?.data);
  const newsCutoff=now-7*86400000;
  const news=newsRows.filter(x=>{
    const title=String(x.title||"")+" "+String(x.description||"");
    const time=epoch(x.publishedAt??x.published_at??x.time??x.date);
    return time!=null&&time>=newsCutoff&&/gold|bullion|precious metal|xau|federal reserve|fed |inflation|treasury yield|us dollar|dollar index|золот|доллар|фрс|инфляц|ставк/i.test(title);
  }).sort((a,b)=>(epoch(b.publishedAt??b.published_at??b.time??b.date)||0)-(epoch(a.publishedAt??a.published_at??a.time??a.date)||0)).slice(0,20);
  const history=events.filter(x=>x.actual!=null&&epoch(x.time??x.date??x.timestamp)>=now-30*86400000);const support=history.filter(x=>x.goldDirection==="support").length,pressure=history.filter(x=>x.goldDirection==="pressure").length,mixed=history.filter(x=>x.goldDirection==="mixed").length,neutral=history.filter(x=>x.goldDirection==="neutral").length;
  const bias=support>pressure+mixed?"Умеренная фундаментальная поддержка золота":pressure>support+mixed?"Фундаментальное давление на золото":"Смешанный фундаментальный фон";
  const latest=[...events].filter(x=>x.actual!=null).sort((a,b)=>(epoch(b.time??b.date??b.timestamp)||0)-(epoch(a.time??a.date??a.timestamp)||0))[0]||null;
  const upcoming=events.filter(x=>epoch(x.time??x.date??x.timestamp)>now&&x.actual==null);
  const confidence=support+pressure+mixed>=4?"Средняя":support+pressure+mixed>=1?"Низкая":"Недостаточно данных";
  const outlook30d=upcoming.length?(`В ближайшие 30 дней ожидаются ${upcoming.length} публикаций высокой важности. Главный сценарий формируется по факту относительно прогноза; до публикации направление предварительное.`):"В ближайшие 30 дней нет доступных подтверждённых событий высокой важности в календаре.";
  return Response.json({ok:calendarResult.status==="fulfilled",updatedAt:new Date().toISOString(),bias,impact:support>pressure+mixed?"Поддержка":pressure>support+mixed?"Давление":"Смешанное",confidence,counts:{support,pressure,mixed,neutral},events,news,lastResult:latest,outlook30d,errors:{calendar:calendarResult.status==="rejected"?String(calendarResult.reason?.message||calendarResult.reason):null,news:newsResult.status==="rejected"?String(newsResult.reason?.message||newsResult.reason):null}}, {headers:{"Cache-Control":"no-store, max-age=0"}});
}
