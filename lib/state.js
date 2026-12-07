const root = globalThis;
if (!root.__gulsiyaGoldState) root.__gulsiyaGoldState = { latest: {}, packetCount: 0, lastReceived: null, events: [] };
export function saveFeed(payload) {
  const s = root.__gulsiyaGoldState;
  const tf = String(payload.timeframe || "UNKNOWN").toUpperCase();
  s.latest[tf] = payload;
  s.packetCount += 1;
  s.lastReceived = new Date().toISOString();
  return s;
}
export function getState() { return root.__gulsiyaGoldState; }
export function addEvent(event) {
  const s = root.__gulsiyaGoldState;
  s.events.unshift({ ...event, at: new Date().toISOString() });
  s.events = s.events.slice(0, 100);
}
