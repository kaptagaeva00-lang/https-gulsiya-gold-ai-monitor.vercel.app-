const TIMEFRAME_MS = {
  M1: 60_000, M2: 120_000, M3: 180_000, M5: 300_000,
  M15: 900_000, M30: 1_800_000, H1: 3_600_000, H4: 14_400_000,
  D1: 86_400_000, W1: 604_800_000,
};
const round = (value, digits = 3) => Number.isFinite(value) ? Number(value.toFixed(digits)) : null;

/** Original Doji line rule. The source indicator's contraction boxes are not used. */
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
    if (range <= 0 || !(Math.abs(open - close) < range * 0.1)) continue;

    const price = (open + close) / 2;
    let touches = 0, crossings = 0, wasTouching = false;
    let previousClose = close;
    for (let j = index + 1; j <= currentIndex; j += 1) {
      const bar = bars[j];
      const barLow = Number(bar.low), barHigh = Number(bar.high), barClose = Number(bar.close);
      const touching = barLow <= price && barHigh >= price;
      if (touching && !wasTouching) touches += 1;
      if ((previousClose < price && barClose > price) || (previousClose > price && barClose < price)) crossings += 1;
      wasTouching = touching;
      previousClose = barClose;
    }

    // Three complete body-crosses through a line mark it as repeatedly broken and weak.
    if (crossings >= 3 || touches >= 5) continue;
    const barsAgo = currentIndex - index;
    lines.push({
      timeframe, price: round(price), candleTime: candle.time ?? null,
      barsAgo, expiresInBars: Math.max(0, lineLength - barsAgo),
      expiresAt: duration && candle.time != null ? Number(candle.time) + duration * lineLength : null,
      distance: Number.isFinite(currentPrice) ? round(Math.abs(currentPrice - price)) : null,
      touches, crossings,
    });
  }
  return lines.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
}

export function buildDojiLinesByTimeframe(reports, timeframes) {
  return Object.fromEntries(timeframes.map(timeframe => [
    timeframe, buildDojiLines(reports?.[timeframe]?.candles ?? [], timeframe, 250),
  ]));
}
