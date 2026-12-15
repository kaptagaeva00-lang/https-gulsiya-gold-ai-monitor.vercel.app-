const TIMEFRAME_MS = {
  M1: 60_000, M2: 120_000, M3: 180_000, M5: 300_000,
  M15: 900_000, M30: 1_800_000, H1: 3_600_000, H4: 14_400_000,
  D1: 86_400_000, W1: 604_800_000,
};
const round = (value, digits = 3) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null;

/** Original Contraction Box & Doji Lines candle rule; box logic is excluded. */
export function buildDojiLines(bars, timeframe, lineLength = 250) {
  if (!Array.isArray(bars) || !bars.length) return [];
  const currentIndex = bars.length - 1;
  const firstVisibleIndex = Math.max(0, currentIndex - lineLength);
  const currentPrice = Number(bars[currentIndex]?.close);
  const duration = TIMEFRAME_MS[timeframe] ?? null;
  const lines = [];
  for (let index = firstVisibleIndex; index <= currentIndex; index += 1) {
    const candle = bars[index];
    if (!candle) continue;
    const open = Number(candle.open), close = Number(candle.close);
    const high = Number(candle.high), low = Number(candle.low);
    if (![open, close, high, low].every(Number.isFinite)) continue;
    const range = high - low;
    if (range <= 0) continue;
    const body = Math.abs(open - close);
    if (!(body < range * 0.1)) continue;
    const price = (open + close) / 2;
    const barsAgo = currentIndex - index;
    lines.push({
      timeframe, price: round(price), candleTime: candle.time ?? null,
      barsAgo, expiresInBars: Math.max(0, lineLength - barsAgo),
      expiresAt: duration && candle.time != null ? Number(candle.time) + duration * lineLength : null,
      distance: Number.isFinite(currentPrice) ? round(Math.abs(currentPrice - price)) : null,
    });
  }
  return lines.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
}
export function buildDojiLinesByTimeframe(reports, timeframes) {
  return Object.fromEntries(timeframes.map(timeframe => [
    timeframe, buildDojiLines(reports?.[timeframe]?.candles ?? [], timeframe, 250),
  ]));
}
