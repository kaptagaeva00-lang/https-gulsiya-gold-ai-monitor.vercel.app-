import { getState, saveFundamental } from "@/lib/state";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Normalized news/fundamental payload endpoint for an authorized data provider.
// The endpoint deliberately does not scrape Investing.com or TradingView pages.
export async function GET() {
  const state = await getState();
  return Response.json({ ok: true, fundamental: state.fundamental || null, persistence: state.fundamentalPersistence || state.persistence || "checking" });
}

export async function POST(request) {
  const expected = process.env.FUNDAMENTAL_INGEST_SECRET;
  const supplied = request.headers.get("x-fundamental-key");
  if (!expected || !supplied || supplied !== expected) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  let payload;
  try { payload = await request.json(); } catch {
    return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return Response.json({ ok: false, error: "Expected a normalized fundamental object" }, { status: 422 });
  }
  const allowedArrays = ["news", "upcoming", "releases", "bullishDrivers", "bearishDrivers"];
  for (const key of allowedArrays) {
    if (payload[key] !== undefined && !Array.isArray(payload[key])) {
      return Response.json({ ok: false, error: key + " must be an array" }, { status: 422 });
    }
  }
  const fundamental = await saveFundamental(payload);
  return Response.json({ ok: true, updatedAt: fundamental.updatedAt, persistence: (await getState()).fundamentalPersistence || "checking" });
}
