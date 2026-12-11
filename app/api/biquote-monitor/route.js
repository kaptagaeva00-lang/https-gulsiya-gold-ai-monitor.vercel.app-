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
  if (!response.ok) throw new Error(`BIQUOTE HTTP ${response¶»§q«^