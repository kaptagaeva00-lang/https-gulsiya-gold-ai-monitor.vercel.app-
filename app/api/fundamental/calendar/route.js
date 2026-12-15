export const dynamic = "force-dynamic";
export const revalidate = 0;

const SOURCE_URL = "https://xoomar.com/api/markets/calendar?importance=high";

function validDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function normalizeEvent(raw, index) {
  const time = validDate(raw.scheduledAt || raw.scheduled_at || raw.datetime || raw.releaseDate || raw.date);
  const actual = raw.actual ?? null;
  const forecast = raw.forecast ?? null;
  const previous = raw.previous ?? null;
  const name = raw.eventName || raw.name || raw.event || raw.title || "Economic release";
  return {
    id: String(raw.id || raw.eventId || [name, time || index].join("-")),
    title: String(name),
    country: raw.country || raw.countryCode || "US",
    currency: raw.currency || "USD",
    time,
    importance: "high",
    importanceLabel: "HIGH · ⭐⭐⭐",
    previous,
    forecast,
    actual,
    unit: raw.unit || null,
    status: actual !== null && actual !== "" ? "released" : "scheduled",
    forecastType: forecast === null || forecast === "" ? "not_provided_by_free_source" : "provider_value",
    modelForecast: null,
    source: "XOOMAR calendar · agency schedules",
    sourceUrl: "https://xoomar.com/economic-calendar-api",
  };
}

export async function GET() {
  const startedAt = Date.now();
  try {
    const response = await fetch(SOURCE_URL, {
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) {
      return Response.json({
        ok: false,
        source: "XOOMAR",
        error: `Calendar source returned HTTP ${response.status}`,
        events: [],
      }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    const payload = await response.json();
    const rows = Array.isArray(payload.data) ? payload.data
      : Array.isArray(payload.events) ? payload.events
      : Array.isArray(payload.results) ? payload.results : null;

    if (!rows) {
      return Response.json({
        ok: false,
        source: "XOOMAR",
        error: "Unexpected calendar response shape",
        events: [],
      }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }

    const now = Date.now();
    const events = rows
      .map(normalizeEvent)
      .filter((event) => event.time && new Date(event.time).getTime() >= now - 24 * 60 * 60 * 1000)
      .sort((a, b) => new Date(a.time) - new Date(b.time));

    return Response.json({
      ok: true,
      source: "XOOMAR",
      sourceUrl: "https://xoomar.com/economic-calendar-api",
      fetchedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      timezone: "Asia/Bishkek",
      importanceFilter: "high",
      events,
      limitations: {
        coverage: "US high-impact economic releases",
        consensusForecast: "not supplied by this free source",
        actualLatency: "source states actuals may appear within the release hour; second-level delivery is not guaranteed",
        classification: "high-impact filter is the provider's classification, not an official government star rating",
      },
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    return Response.json({
      ok: false,
      source: "XOOMAR",
      error: error?.name === "TimeoutError" ? "Calendar source timeout" : "Calendar source unavailable",
      events: [],
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
