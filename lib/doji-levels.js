// GULSIYA Doji Levels
// Detects closed doji candles and marks the midpoint of each candle body.
// The live (last) bar is excluded so the level cannot move while a candle forms.
export const DOJI_TIMEFRAMES = ["MN1", "W1", "D1", "H4", "H1"];
export const DOJI_BODY_MAX_PERCENT = 10;

export function buildDojiLevels(payload, timeframe) {
  const source = Array.isArray(payload?.gold) ? payload.gold : [];
  const closedBars = source.slice(0, -1);
  const lines = [];

  for (let index = 0; index < closedBars.length; index++) {
    const candle = closedBars[index];
    const open = Number(candle?.open);
    const close = Number(candle?.close);
    const high = Number(candle?.high);
    const low = Number(candle?.low);
    if (![open, close, high, low].every(Number.isFinite)) continue;

    const range = high - low;
    if (range <= 0) continue;
    const bodyPercent = (Math.abs(close - open) / range) * 100;
    if (bodyPercent <= DOJI_BODY_MAX_PERCENT) {
      lines.push({
        index,
        time: candle.time ?? null,
        price: Number(((open + close) / 2).toFixed(3)),
        bodyPercent: Number(bodyPercent.toFixed(2))
      });
    }
  }

  return {
    timeframe,
    candles: closedBars,
    lines,
    count: lines.length,
    bodyMaxPercent: DOJI_BODY_MAX_PERCENT
  };
}

export function buildAllDojiLevels(latest = {}) {
  return Object.fromEntries(
    DOJI_TIMEFRAMES.map(tf => [tf, buildDojiLevels(latest[tf], tf)])
  );
}
