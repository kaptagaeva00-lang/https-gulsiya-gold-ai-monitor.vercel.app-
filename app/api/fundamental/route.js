export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BASE = "https://biquote.io/api";
const TZ = "Asia/Bishkek";
const GOLD_RELEVANT = /(non.?farm|payroll|employment|unemployment|jobless|cpi|pce|ppi|inflation|fomc|fed|federal reserve|interest rate|rate decision|powell|treasury|bond yield|gdp|ism|pmi|retail sales|wage|claims|central bank|consumer confidence|durable goods)/i;
const NEWS_RELEVANT = /(gold|bullion|xau|federal reserve|\bfed\b|powell|treasury|yield|inflation|cpi|pce|nfp|nonfarm|jobs report|dollar|usd|trump|tariff|sanction|war|ceasefire|iran|israel|ukraine|geopolit|central bank)/i;

async function getJson(url) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error("BiQuote HTTP " + response.status);
  return response.json();
}
function toTime(value) {
  const n = Date.parse(value || "");
  return Number.isFinite(n) ? n : null;
}
function eventDirection(event) {
  const name = String(event.name || "");
  const actual = Number(event.actual), forecast = Number(event.forecast);
  if (event.actual == null || event.forecast == null || !Number.isFinite(actual) || !Number.isFinite(forecast)) {
    return { pressure: "условно", strength: "ожидается", explanation: "Направление станет понятнее после факта и реакции рынка." };
  }
  const delta = actual - forecast;
  if (Math.abs(delta) < 1e-9) return { pressure: "нейтральное", strength: "слабое", explanation: "Факт совпал с прогнозом; важна реакция доходностей и доллара." };
  const isInflation = /(cpi|pce|ppi|inflation|wage|average hourly earnings)/i.test(name);
  const isJobs = /(non.?farm|payroll|employment change|job openings|jolts)/i.test(name);
  const isUnemployment = /unemployment rate|jobless claims/i.test(name);
  const isGrowth = /(gdp|ism|pmi|retail sales|industrial production|consumer confidence)/i.test(name);
  let gold = null, reason = "";
  if (isInflation) { gold = delta < 0 ? "BUY" : "SELL"; reason = delta < 0 ? "Инфляция ниже ожиданий может ослабить ожидания жёсткой политики ФРС." : "Инфляция выше ожиданий может поддержать доллар и доходности." }
  else if (isUnemployment) { gold = delta > 0 ? "BUY" : "SELL"; reason = delta > 0 ? "Более высокая безработица/число заявок может усилить ожидания смягчения." : "Более сильный рынок труда может поддержать доллар и доходности." }
  else if (isJobs || isGrowth) { gold = delta > 0 ? "SELL" : "BUY"; reason = delta > 0 ? "Более сильные данные могут поддержать доллар и доходности." : "Более слабые данные могут усилить ожидания смягчения политики." }
  if (!gold) return { pressure: "неоднозначное", strength: "среднее", explanation: "Для этой публикации нельзя надёжно вывести знак только из отклонения; требуется анализ деталей." };
  return { pressure: gold, strength: "предварительное", explanation: reason + " Это макрореакция первого порядка, не гарантия движения XAUUSD." };
}
function labelImpact(event) {
  const name = String(event.name || "");
  if (/(fomc|interest rate|rate decision|non.?farm|cpi|pce)/i.test(name)) return "сильное";
  if (/(ppi|employment|unemployment|gdp|ism|pmi|retail sales|wage|powell)/i.test(name)) return "среднее";
  return "среднее";
}
function fmt(v, unit, multiplier) {
  if (v == null || v === "") return "нет значения";
  let n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  let s = n.toLocaleString("en-US", { maximumFractionDigits: 3 });
  if (multiplier === "thousands") s += "K";
  else if (unit === "percent") s += "%";
  else if (unit === "currency") s = "$" + s;
  return s;
}
function eventView(e) {
  const direction = eventDirection(e);
  return {
    id: e.id, name: e.name, country: e.countryCode, currency: e.currency,
    time: e.time, timeMode: e.timeMode, importance: e.importance,
    actual: fmt(e.actual, e.unit, e.multiplier), forecast: fmt(e.forecast, e.unit, e.multiplier),
    previous: fmt(e.previous, e.unit, e.multiplier), revisedPrevious: e.revisedPrevious == null ? null : fmt(e.revisedPrevious, e.unit, e.multiplier),
    impact: labelImpact(e), ...direction, published: e.actual != null
  };
}
function newsView(a) {
  return { title: a.title || "Без заголовка", description: a.description || "", publisher: a.source || a.publisher || "Источник не указан", publishedAt: a.publishedAt || a.publishedDate || null, url: a.url || null };
}
export async function GET() {
  const now = new Date();
  const from = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const to = new Date(now.getTime() + 30 * 24 * 3600 * 1000).toISOString();
  const [calendarResult, newsResult] = await Promise.allSettled([
    getJson(BASE + "/calendar?from=" + encodeURIComponent(from) + "&to=" + encodeURIComponent(to) + "&countries=US,EU,GB,JP,CH,CA,AU&importance=high&limit=300"),
    getJson(BASE + "/news/market?language=en&country=US&maxResults=50")
  ]);
  const calendarOk = calendarResult.status === "fulfilled" && Array.isArray(calendarResult.value);
  const newsOk = newsResult.status === "fulfilled" && Array.isArray(newsResult.value);
  const events = calendarOk ? calendarResult.value.filter(e => e.importance === "high" && GOLD_RELEVANT.test(e.name || "") && e.type !== "holiday").map(eventView) : [];
  const newsRaw = newsOk ? newsResult.value : [];
  const news = newsRaw.filter(a => NEWS_RELEVANT.test([a.title, a.description].join(" "))).slice(0, 30).map(newsView);
  const upcoming = events.filter(e => !e.published && toTime(e.time) >= now.getTime()).sort((a,b)=>toTime(a.time)-toTime(b.time));
  const published = events.filter(e => e.published).sort((a,b)=>toTime(b.time)-toTime(a.time));
  const bishkekNow = new Date(now.getTime() + 6 * 3600 * 1000);
  const todayStartUtc = Date.UTC(bishkekNow.getUTCFullYear(), bishkekNow.getUTCMonth(), bishkekNow.getUTCDate()) - 6 * 3600 * 1000;
  const todayEndUtc = todayStartUtc + 24 * 3600 * 1000;
  const todayEvents = events.filter(e => { const t=toTime(e.time); return t!==null && t>=todayStartUtc && t<todayEndUtc; });
  const next = upcoming[0] || null;
  const biasCounts = published.reduce((a,e)=>{ if(e.pressure==="BUY")a.buy++; if(e.pressure==="SELL")a.sell++; return a; },{buy:0,sell:0});
  const bias = biasCounts.buy>biasCounts.sell ? "Последние опубликованные макроданные дают предварительное преимущество BUY" : biasCounts.sell>biasCounts.buy ? "Последние опубликованные макроданные дают предварительное преимущество SELL" : "Однозначный фундаментальный уклон не подтверждён";
  const thirtyDay = upcoming.slice(0,20).map(e=>({name:e.name,time:e.time,scenario:e.pressure==="условно"?"До выхода: сценарии выше/ниже прогноза; знак пока не определён.":e.explanation,pressure:e.pressure,impact:e.impact}));
  const errors = [];
  if (!calendarOk) errors.push("Экономический календарь BiQuote временно недоступен.");
  if (!newsOk) errors.push("Лента новостей BiQuote временно недоступна.");
  return Response.json({
    ok: calendarOk || newsOk, source:"BiQuote", timezone:TZ, updatedAt:now.toISOString(),
    status: errors.length ? "partial" : "live", errors,
    today:{summary:published.length ? bias : "Недостаточно опубликованных макроданных для надёжного фундаментального уклона.",events:todayEvents},
    news,
    before:{next,events:upcoming},
    after:{events:published.slice(0,20)},
    thirtyDay:{events:thirtyDay, note:"Сценарии строятся по календарю сильных публикаций. Это не точный ценовой прогноз."},
    combined:{bias,technicalSource:"MT5 Exness: закрытые свечи, фиксированные уровни, структура, SMT/Stochastic и режим рынка. Фундаментальный и технический уклон сравниваются только при наличии свежих данных."},
    counts:{highImpactEvents:events.length,upcoming:upcoming.length,news:news.length}
  }, { headers: { "Cache-Control":"no-store" } });
}
