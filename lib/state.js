import { list, get, put } from "@vercel/blob";

const KEY = "gulsiya/monitor-state.json";
const MAX_BARS = 300;
const MAX_EVENTS = 100;
const MAX_ALERT_KEYS = 300;
const PERSIST_INTERVAL_MS = 30_000;
const memory = globalThis;

if (!memory.__gulsiyaGoldState) {
  memory.__gulsiyaGoldState = {
    latest: {},
    packetCount: 0,
    lastReceived: null,
    events: [],
    alertKeys: [],
  };
}

async function readBlob() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;

  try {
    const { blobs } = await list({ prefix: KEY, limit: 1, access: "private" });
    if (!blobs?.length) return null;

    const result = await get(blobs[0].pathname, { access: "private" });
    if (!result || result.statusCode !== 200 || !result.stream) return null;

    return await new Response(result.stream).json();
  } catch (error) {
    console.error("Private Blob read failed", error);
    return null;
  }
}

async function persist(state) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return "unavailable";
  if (memory.__gulsiyaPersistInFlight) return "pending";

  const now = Date.now();
  const lastAttempt = memory.__gulsiyaLastPersistAttempt || 0;
  if (now - lastAttempt < PERSIST_INTERVAL_MS) return "pending";

  memory.__gulsiyaLastPersistAttempt = now;
  memory.__gulsiyaPersistInFlight = true;

  try {
    await put(KEY, JSON.stringify(state), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return "saved";
  } catch (error) {
    // Do not permanently disable retries: the store may be re-enabled later.
    console.error("Private Blob write failed", error);
    return "failed";
  } finally {
    memory.__gulsiyaPersistInFlight = false;
  }
}

export async function getState() {
  if (!memory.__gulsiyaGoldState.__loaded) {
    const stored = await readBlob();
    if (stored) {
      memory.__gulsiyaGoldState = {
        ...stored,
        latest: stored.latest || {},
        events: (stored.events || []).slice(0, MAX_EVENTS),
        alertKeys: (stored.alertKeys || []).slice(-MAX_ALERT_KEYS),
        __loaded: true,
      };
    } else {
      memory.__gulsiyaGoldState.__loaded = true;
    }
  }

  return memory.__gulsiyaGoldState;
}

export async function saveFeed(payload) {
  const state = await getState();
  const timeframe = String(payload.timeframe || "UNKNOWN").toUpperCase();

  // Keep only the newest 300 bars per symbol and timeframe.
  const compactPayload = {
    ...payload,
    timeframe,
    gold: Array.isArray(payload.gold) ? payload.gold.slice(-MAX_BARS) : [],
    silver: Array.isArray(payload.silver) ? payload.silver.slice(-MAX_BARS) : [],
  };

  state.packetCount = (state.packetCount || 0) + 1;
  state.lastReceived = new Date().toISOString();
  state.latest[timeframe] = {
    ...compactPayload,
    receivedAt: state.lastReceived,
  };

  const persistence = await persist(state);
  if (persistence === "saved") {
    state.persistence = "vercel_blob_private";
  } else if (persistence === "failed" || persistence === "unavailable") {
    state.persistence = "memory_only";
  } else if (!state.persistence) {
    state.persistence = "pending";
  }

  return state;
}

export async function setTelegramChatId(chatId) {
  const state = await getState();
  state.telegramChatId = String(chatId);
  await persist(state);
  return true;
}

export async function addEvent(event) {
  const state = await getState();
  const key = event.key;

  if (key && state.alertKeys?.includes(key)) return false;

  if (key) {
    state.alertKeys = [...(state.alertKeys || []), key].slice(-MAX_ALERT_KEYS);
  }

  state.events = [
    { ...event, at: new Date().toISOString() },
    ...(state.events || []),
  ].slice(0, MAX_EVENTS);

  const persistence = await persist(state);
  if (persistence === "saved") {
    state.persistence = "vercel_blob_private";
  } else if (persistence === "failed" || persistence === "unavailable") {
    state.persistence = "memory_only";
  } else if (!state.persistence) {
    state.persistence = "pending";
  }

  return true;
}


export async function saveFundamental(payload) {
  const state = await getState();
  state.fundamental = { ...payload, updatedAt: payload.updatedAt || new Date().toISOString() };
  const persistence = await persist(state);
  state.fundamentalPersistence = persistence;
  return state.fundamental;
}
