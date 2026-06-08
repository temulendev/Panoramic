// Minimal in-memory TTL cache. Per-process; fine for an MVP / single instance.
// (On serverless this is best-effort per warm instance — see NOTES.md.)

interface Entry<T> {
  value: T;
  expires: number;
}

const store = new Map<string, Entry<unknown>>();

export function cacheGet<T>(key: string): T | null {
  const e = store.get(key) as Entry<T> | undefined;
  if (!e) return null;
  if (Date.now() > e.expires) {
    store.delete(key);
    return null;
  }
  return e.value;
}

export function cacheSet<T>(key: string, value: T, ttlMs: number): void {
  store.set(key, { value, expires: Date.now() + ttlMs });
}

export function cacheTtlMs(): number {
  const minutes = Number(process.env.PANORAMIC_CACHE_MINUTES ?? 30);
  return Math.max(1, minutes) * 60_000;
}
