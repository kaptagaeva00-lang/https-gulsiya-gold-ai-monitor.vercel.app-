import { getState } from "@/lib/state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INTERVALS = {
  M1: "1m", M2: "2m", M3: "3m", M5: "5m", M15: "15m",
  M30: "30m", H1: "1h", H4: "4h", D1: "1d", W1: "1w", MN1: "1M",
};

const first = (obj, keys) => {
  for (const key of keys) if (obj?.[key] !== undefined && obj?.[key] !== null) return obj[key];
  return null;
};

function toEpochMs(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" || /^\d+(\.\d+)?$/.test(String(value))) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return Math.round(n < 1e11 ? n * 1000 : n);
  }
  let s = String(value);
  if (/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d/.test(s) && !/[zZ]|[+-]\d\d:?\d\d$/.test(s)) s = s.replace(" ", "T") + "Z";
  const n = Date.parse(s);
  return Number.isFinite(n) ? n : null;
}

function locateArray(value, depth = 0) {
  if (Array.isArray(value)) {
    if (!value.length || (typeof value[0] === "object" && value[0] !== null) || Array.isArray(value[0])) return value;
    return null;
  }
  if (!value || typeof value !== "object" || depth > 5) return null;
  const preferred = ["candles", "ohlc", "bars", "data", "results", "items", "history"];
  for (const key of preferred) {
    const found = locateArray(value[key], depth + 1);
    if (found) return found;
  }
  for (const child of Object.values(value)) {
    const found = locateArray(child, depth + 1);
    if (found) return found;
  }
  return null;
}

function normalizeCandle(row) {
  if (Array.isArray(row)) {
    const time = toEpochMs(row[0]);
    const values = row.slice(1, 5).map(Number);
    if (!time || values.length < 4 || !values.every(Number.isFinite)) return null;
    return { time, open: values[0], high: values[1], low: values[2], close: values[3], isOpen: false };
  }
  if (!row || typeof row !== "object") return null;
  const time = toEpochMs(first(row, ["time", "timestamp", "datetime", "date", "openTime", "open_time", "time_open", "start", "ts", "t"]));
  const open = Number(first(row, ["open", "o", "Open"]));
  const high = Number(first(row, ["high", "h", "High"]));
  const low = Number(first(row, ["low", "l", "Low"]));
  const close = Number(first(row, ["close", "c", "Close"]));
  if (!time || ![open, high, low, close].every(Number.isFinite)) return null;
  const flag = first(row, ["isOpen", "is_open", "forming", "isCurrent"]);
  return { time, open, high, low, close, isOpen: flag === true || flag === 1 || flag === "true" };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const tf = String(searchParams.get("tf") || "M1").toUpperCase();
  const interval = INTERVALS[tf];
  if (!interval) return Response.json({ ok: false, error: "Unsupported timeframe" }, { status: 400 });

  const state = await getState();
  const exnessBars = Array.isArray(state.latest?.[tf]?.gold) ? state.latest[tf].gold : [];
  const url = "https://biquote.io/api/XAUUSD/ohlc?interval=" + encodeURIComponent(interval) + "&limit=300";

  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    const rawText = await response.text();
    if (!response.ok) {
      return Response.json({
        ok: false, timeframe: tf, error: "Biquote вернул HTTP " + response.status,
        exnessCount: exnessBars.length, biquoteCount: 0, sourceUrl: url,
      }, { status: 502 });
    }
    let payload;
    try { payload = JSON.parse(rawText); }
    catch {
      return Response.json({ ok: false, timeframe: tf, error: "Biquote вернул не JSON", exnessCount: exnessBars.length, schema: rawText.slice(0, 300) }, { status: 502 });
    }

    const sourceRows = locateArray(payload) || [];
    const biquoteBars = sourceRows.map(normalizeCandle).filter(Boolean).sort((a, b) => a.time - b.time);
    const sample = sourceRows[0] ?? null;
    if (!biquoteBars.length) {
      return Response.json({
        ok: false, timeframe: tf, error: "Не удалось распознать формат свечей Biquote",
        exnessCount: exnessBars.length, biquoteCount: 0,
        schemaKeys: sample && typeof sample === "object" ? Object.keys(sample) : Object.keys(payload || {}),
        sample: sample ? JSON.stringify(sample).slice(0, 500) : JSON.stringify(payload).slice(0, 500),
      }, { status: 502 });
    }

    return Response.json({
      ok: true, timeframe: tf, interval, source: "Biquote API", fetchedAt: new Date().toISOString(),
      timezone: "UTC", biquoteCount: biquoteBars.length, exnessCount: exnessBars.length,
      biquoteBars, exnessBars: exnessBars.map((b) => ({
        time: toEpochMs(b.time), open: Number(b.open), high: Number(b.high),
        low: Number(b.low), close: Number(b.close),
      })).filter((b) => b.time && [b.open, b.high, b.low, b.close].every(Number.isFinite)),
      sourceUrl: url,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({
      ok: false, timeframe: tf, error: error?.name === "TimeoutError" ? "Biquote API: превышено время ожидания" : "Не удалось получить свечи Biquote",
      details: String(error?.message || error).slice(0, 240), exnessCount: exnessBars.length,
    }, { status: 502 });
  }
}
