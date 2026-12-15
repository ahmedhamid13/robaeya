import fs from "node:fs";
import path from "node:path";
import type { MosqueOption } from "@/types/database";

const DEFAULT_DAILY_LIMIT = 1000; // Generous daily cap with 10-min cache + Google Cloud $1 budget alerts
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes in-memory cache
const QUOTA_FILE = path.resolve(process.cwd(), ".local-data/google-places-quota.json");

interface QuotaState {
  date: string;
  count: number;
}

interface CacheEntry {
  expiresAt: number;
  mosques: MosqueOption[];
}

const memoryCache = new Map<string, CacheEntry>();
let memoryQuota: QuotaState = { date: "", count: 0 };

function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDailyLimit(): number {
  const parsed = Number(process.env.GOOGLE_PLACES_DAILY_LIMIT ?? DEFAULT_DAILY_LIMIT);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_DAILY_LIMIT;
}

function readQuota(): QuotaState {
  const today = todayUTC();
  try {
    if (fs.existsSync(QUOTA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE, "utf8")) as QuotaState;
      if (parsed.date === today) {
        memoryQuota = parsed;
        return parsed;
      }
    }
  } catch {
    // Fallback to memory quota (e.g., serverless production filesystem)
  }
  if (memoryQuota.date !== today) {
    memoryQuota = { date: today, count: 0 };
  }
  return memoryQuota;
}

function writeQuota(state: QuotaState): void {
  memoryQuota = state;
  try {
    fs.mkdirSync(path.dirname(QUOTA_FILE), { recursive: true });
    fs.writeFileSync(QUOTA_FILE, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Ignore on read-only serverless filesystems
  }
}

export function getCachedMosques(cacheKey: string): MosqueOption[] | null {
  const entry = memoryCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(cacheKey);
    return null;
  }
  return entry.mosques;
}

export function setCachedMosques(cacheKey: string, mosques: MosqueOption[]): void {
  const now = Date.now();
  if (memoryCache.size > 300) {
    for (const [k, v] of memoryCache.entries()) {
      if (now > v.expiresAt) memoryCache.delete(k);
    }
    if (memoryCache.size > 300) {
      const firstKey = memoryCache.keys().next().value;
      if (firstKey) memoryCache.delete(firstKey);
    }
  }
  memoryCache.set(cacheKey, {
    expiresAt: now + CACHE_TTL_MS,
    mosques,
  });
}

/**
 * Consumes 1 Google Places API call if under the strict daily cap.
 * Returns { allowed, used, limit }.
 */
export function consumeGooglePlacesQuota(): {
  allowed: boolean;
  used: number;
  limit: number;
} {
  const limit = getDailyLimit();
  const state = readQuota();
  if (state.count >= limit) {
    return { allowed: false, used: state.count, limit };
  }
  const next = { date: todayUTC(), count: state.count + 1 };
  writeQuota(next);
  return { allowed: true, used: next.count, limit };
}
