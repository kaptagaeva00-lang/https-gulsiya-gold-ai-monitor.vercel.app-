import { analyze } from "@/lib/analysis";
import { FIXED_LEVELS, assessFixedLevels, levelConfluences } from "@/lib/fixed-levels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const BASE = "https://biquote.io/api";
const TFS = ["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const DIRECT = {
  M1: ["1m", "XAUUSD", 300],
  M5: ["5m", "XAUUSD", 288],
  M15: ["15m", "XAUUSD", 192],
  M30: ["30m", "XAUUSD", 192],
  H1: ["1h", "XAUUSD", 168],
  H4: ["4h", "XAUUSD", 180],
  D1: ["1d", "XAUUSD", 500],
};

const asArray = (v) => Array.isArray(v) ? v : [];
const epoch = (v) => {
  if (typeof v === "number") return v < 1e11 ? v * 1000 : v;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};
function normalizeBar(b) {
  if (!b || typeof b !== "object") return null;
  const time = epoch(b.openTime ?? b.timestamp ?? b.time ?? b.date);
  const open = Number(b.open), high = Number(b.high), low = Number(b.low), close = Number(b.close);
  if (!time || ![open, high, low, close].every(Number.isFinite)) return null;
  return { time, open, high, low, close, tickVolume: Number(b.tickVolume || 0), isOpen: Boolean(b.isOpen) };
}
async function getJson(path) {
  const response = await fetch(BASE + path, {
    cache: "no-store",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`BIQUOTE HTTP ${response.status}: ${body.slice(0, 180)}`);
  return JSON.parse(body);
}
async function rawBars(symbol, interval, limit) {
  const payload = await getJson(`/${symbol}/ohlc?interval=${interval}&limit=${limit}`);
  return asArray(payload?.bars).map(normalizeBar).filter(Boolean).filter((bar) => !bar.isOpen).sort((a,b) => a.time-b.time);
}
function bucketStart(time, tf) {
  const d = new Date(time);
  if (tf === "M2" || tf === "M3") {
    const mins = Number(tf.slice(1));
    return Math.floor(time / (mins * 60000)) * mins * 60000;
  }
  if (tf === "W1") {
    const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const mondayOffset = (day.getUTCDay() + 6) % 7;
    day.setUTCDate(day.getUTCDate() - mondayOffset);
    return day.getTime();
  }
  if (tf === "MN1") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  return time;
}
function aggregate(bars, tf) {
  const groups = new Map();
  for (const bar of bars) {
    const key = bucketStart(bar.time, tf);
    const current = groups.get(key);
    if (!current) groups.set(key, { time: key, open: bar.open, high: bar.high, low: bar.low, close: bar.close, tickVolume: bar.tickVolume || 0 });
    else {
      current.high = Math.max(current.high, bar.high);
      current.low = Math.min(current.low, bar.low);
      current.close = bar.close;
      current.tickVolume += bar.tickVolume || 0;
    }
  }
  const now=Date.now();
  const endOf=(start)=>{
    if(tf==="M2"||tf==="M3")return start+Number(tf.slice(1))*60000;
    if(tf==="W1")return start+7*86400000;
    if(tf==="MN1"){const d=new Date(start);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);}
    return start;
  };
  return [...groups.values()].filter(bar=>endOf(bar.time)<=now).sort((a,b) => a.time-b.time);
}
async function goldBars(tf, cache) {
  if (DIRECT[tf]) {
    const [interval, symbol, limit] = DIRECT[tf];
    const key = `${symbol}:${interval}`;
    if (!cache.has(key)) cache.set(key, rawBars(symbol, interval, limit));
    return cache.get(key);
  }
  const baseTf = tf === "M2" || tf === "M3" ? "1m" : "1d";
  const key = `XAUUSD:${baseTf}`;
  if (!cache.has(key)) cache.set(key, rawBars("XAUUSD", baseTf, baseTf === "1m" ? 300 : 500));
  return aggregate(await cache.get(key), tf).slice(-(tf === "MN1" ? 120 : 300));
}
async function silverBars(tf, cache) {
  const directInterval = ({M1:"1m",M2:"1m",M3:"1m",M5:"5m",M15:"15m",M30:"30m",H1:"1h",H4:"4h",D1:"1d",W1:"1d",MN1:"1d"})[tf];
  const key = `XAGUSD:${directInterval}`;
  if (!cache.has(key)) cache.set(key, rawBars("XAGUSD", directInterval, directInterval === "1m" ? 300 : directInterval === "1d" ? 500 : 192));
  const bars = await cache.get(key);
  return ["M2","M3","W1","MN1"].includes(tf) ? aggregate(bars, tf) : bars;
}

function macroRelevant(name){
  return /nonfarm payroll|non-farm payroll|payrolls|consumer price|\bCPI\b|core CPI|personal consumption expenditure|\bPCE\b|FOMC|federal funds rate|interest rate decision|fed chair|powell|unemployment rate|average hourly earnings|retail sales|ISM manufacturing|ISM services|JOLTS|initial jobless claims/i.test(String(name||""));
}
function dojiSnapshot(reports){
  const result={};
  for(const tf of ["MN1","W1","D1","H4","H1"]){
    const bars=asArray(reports?.[tf]?.candles).filter(b=>b&&Number.isFinite(+b.open)&&Number.isFinite(+b.close)&&Number.isFinite(+b.high)&&Number.isFinite(+b.low));
    result[tf]=bars.filter(b=>{const span=+b.high- +b.low;return span>0&&Math.abs(+b.close- +b.open)/span<=.10;}).slice(-30).map(b=>({time:b.time,price:Number(((+b.open+ +b.close)/2).toFixed(3)),open:+b.open,close:+b.close}));
  }
  return result;
}
function referenceSnapshot(reports,openBar){
  const d=asArray(reports?.D1?.candles),w=asArray(reports?.W1?.candles);
  const now=new Date(),weekStart=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-((now.getUTCDay()+6)%7));
  const completedWeeks=w.filter(bar=>Number(bar.time)<weekStart),pd=d.at(-1),pw=completedWeeks.at(-1),dailyOpen=openBar?.open??null;
  return {PDL:pd?.low??null,PDH:pd?.high??null,PDClose:pd?.close??null,PWL:pw?.low??null,PWH:pw?.high??null,PWClose:pw?.close??null,dailyOpen:dailyOpen==null?null:Number(dailyOpen),dailyGap:dailyOpen!=null&&pd?.close!=null?Number((dailyOpen-pd.close).toFixed(3)):null,dailyGapState:dailyOpen==null||pd?.close==null?"недостаточно данных":dailyOpen>pd.close?"гэп вверх":dailyOpen<pd.close?"гэп вниз":"без гэпа"};
}

export async function GET() {
  const started = Date.now();
  const cache = new Map();
  const jobs = TFS.map(async (tf) => {
    const gold = await goldBars(tf, cache);
    const minimumBars = tf === "MN1" ? 12 : 30;
    if (gold.length < minimumBars) {
      const levelsEvents = assessFixedLevels(tf, gold);
      return [tf, {
        timeframe: tf, status: "недостаточно данных", source: "Biquote",
        error: `${tf}: получено ${gold.length} закрытых свечей; для расчёта нужно ${minimumBars}`,
        price: gold.at(-1)?.close ?? null, goldBars: gold.length, silverBars: 0,
        barTime: gold.at(-1)?.time ?? null, candles: gold.slice(-120), levelsEvents,
      }];
    }
    let silver = [];
    let silverError = null;
    try { silver = await silverBars(tf, cache); } catch (error) { silverError = error.message; }
    const report = analyze({ timeframe: tf, gold, silver }, { silver });
    const levelsEvents = assessFixedLevels(tf, gold);
    return [tf, {
      ...report,
      source: "Biquote",
      feedFresh: true,
      goldBars: gold.length,
      silverBars: silver.length,
      silverStatus: silver.length >= 20 ? "ok" : "unavailable",
      silverError,
      barTime: gold.at(-1).time,
      feedAgeSeconds: Math.max(0, Math.floor((Date.now() - gold.at(-1).time) / 1000)),
      levelsEvents,
      candles: gold.slice(-120),
    }];
  });
  const settled = await Promise.allSettled(jobs);
  const reports = {};
  settled.forEach((result, index) => {
    const tf = TFS[index];
    reports[tf] = result.status === "fulfilled"
      ? result.value[1]
      : { timeframe: tf, status: "недостаточно данных", source: "Biquote", error: String(result.reason?.message || result.reason) };
  });

  const rangeFrom = new Date(Date.now() - 35 * 86400000).toISOString();
  const rangeTo = new Date(Date.now() + 35 * 86400000).toISOString();
  const [quoteResult, newsResult, calendarResult, dailyBarsResult] = await Promise.allSettled([
    getJson("/XAUUSD"),
    getJson("/news/market?symbol=XAUUSD&language=ru&country=US&maxResults=30"),
    getJson(`/calendar?from=${encodeURIComponent(rangeFrom)}&to=${encodeURIComponent(rangeTo)}&countries=US&importance=high&limit=500`),
    getJson("/XAUUSD/ohlc?interval=1d&limit=3"),
  ]);
  const quote = quoteResult.status === "fulfilled" ? quoteResult.value : null;
  const latestPrice = Number(quote?.mid ?? quote?.bid);
  const ready = TFS.filter((tf) => reports[tf]?.status === "ok");
  const newsPayload = newsResult.status === "fulfilled" ? newsResult.value : null;
  const calendarPayload = calendarResult.status === "fulfilled" ? calendarResult.value : null;
  const dailyBarsPayload = dailyBarsResult.status === "fulfilled" ? dailyBarsResult.value : null;
  const dailyOpenBar = asArray(dailyBarsPayload?.bars).map(normalizeBar).find(b=>b?.isOpen) || null;
  const newsRows = Array.isArray(newsPayload) ? newsPayload : asArray(newsPayload?.items ?? newsPayload?.articles ?? newsPayload?.data);
  const newsCutoff = Date.now() - 7 * 86400000;
  const news = newsRows.filter((item) => {
    const text = String(item.title || "") + " " + String(item.description || "");
    const date = epoch(item.publishedAt ?? item.published_at ?? item.time ?? item.date);
    const relevant = /gold|bullion|precious metal|xau|federal reserve|fed |inflation|treasury yield|us dollar|dollar index|tariff|central bank|geopolit|золот|доллар|фрс|инфляц|доходност|ставк|федеральн|геополит|тариф/i.test(text);
    return relevant && date != null && date >= newsCutoff;
  }).sort((a,b)=>(epoch(b.publishedAt ?? b.published_at ?? b.time ?? b.date)||0)-(epoch(a.publishedAt ?? a.published_at ?? a.time ?? a.date)||0)).slice(0,20);
  const calendarRows = Array.isArray(calendarPayload) ? calendarPayload : asArray(calendarPayload?.items ?? calendarPayload?.events ?? calendarPayload?.data);
  const calendar = calendarRows.filter((event) => {
      const importance = String(event.importance ?? event.impact ?? "").toLowerCase();
      const isHigh = importance === "high" || importance.includes("3") || importance.includes("важ");
      return isHigh && (event.countryCode === "US" || event.currency === "USD") && macroRelevant(event.name);
    }).map((event) => {
      const name = String(event.name || "").toLowerCase();
      const actual = Number(event.actual), forecast = Number(event.forecast);
      if (event.actual == null || event.forecast == null || !Number.isFinite(actual) || !Number.isFinite(forecast)) {
        return { ...event, goldImpact: "Ожидается публикация", goldDirection: "pending" };
      }
      const delta = actual - forecast;
      const jobs = /nonfarm|payroll|employment change|jobless claims/.test(name);
      const unemployment = /unemployment rate/.test(name);
      const wages = /average hourly earnings|hourly earnings|wage/.test(name);
      const inflation = /cpi|consumer price|pce|inflation/.test(name);
      const rates = /interest rate|fomc|fed funds|federal funds/.test(name);
      const usdGrowth = /gdp|retail sales|ism|pmi|industrial production/.test(name);
      let direction = "mixed";
      if (jobs || unemployment || wages || inflation || rates || usdGrowth) {
        const usdStrong = jobs ? delta > 0 : unemployment ? delta < 0 : delta > 0;
        direction = delta === 0 ? "neutral" : usdStrong ? "pressure" : "support";
      }
      const goldImpact = direction === "support" ? "Благоприятно для золота" : direction === "pressure" ? "Создаёт давление на золото" : direction === "neutral" ? "Нейтрально для золота" : "Недостаточно данных для вывода";
      return { ...event, goldImpact, goldDirection: direction };
    }).slice(0, 500);
  const events = ready.flatMap((tf) => (reports[tf].levelsEvents || []).map((event) => ({ ...event, timeframe: tf }))).slice(0, 100);
  return Response.json({
    ok: ready.length > 0,
    source: "Biquote API",
    provider: "Biquote",
    fetchedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    timeframes: TFS,
    readyTimeframes: ready,
    missingTimeframes: TFS.filter((tf) => !ready.includes(tf)),
    reports,
    quote,
    price: Number.isFinite(latestPrice) ? latestPrice : null,
    quoteFresh: quote ? !quote.stale : false,
    quoteAgeSeconds: quote?.quoteAgeSeconds ?? null,
    marketState: quote?.marketState ?? "unknown",
    news: { ok: newsResult.status === "fulfilled", items: news, error: newsResult.status === "rejected" ? String(newsResult.reason?.message || newsResult.reason) : null },
    calendar: { ok: calendarResult.status === "fulfilled", items: calendar, error: calendarResult.status === "rejected" ? String(calendarResult.reason?.message || calendarResult.reason) : null },
    events,
    levels: FIXED_LEVELS,
    confluences: levelConfluences(),
    dojiLevels: dojiSnapshot(reports),
    referenceLevels: referenceSnapshot(reports, dailyOpenBar),
    sourceHealth: { provider: "Biquote", quote: quoteResult.status === "fulfilled" ? "ok" : "unavailable", candles: ready.length + "/11", calendar: calendarResult.status === "fulfilled" ? "ok" : "unavailable", news: newsResult.status === "fulfilled" ? "ok" : "unavailable", lastQuoteTime: quote?.timestamp ?? null },
    errors: settled.filter((x) => x.status === "rejected").map((x) => String(x.reason?.message || x.reason)),
    quoteError: quoteResult.status === "rejected" ? String(quoteResult.reason?.message || quoteResult.reason) : null,
    timezone: "Asia/Bishkek",
    readOnly: true,
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
