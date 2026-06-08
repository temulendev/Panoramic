import { JSDOM, VirtualConsole } from "jsdom";
import { Readability } from "@mozilla/readability";
import { cacheGet, cacheSet } from "./cache";
import type { ExtractResult } from "./types";

// ─────────────────────────────────────────────────────────────
// Full-article fetch + extraction layer.
//
// RSS now provides URL + headline + source + timestamp ONLY. This module
// turns a URL into CLEAN, full article text using a readability-style parser
// (Mozilla Readability). Navigation, ads, related links and cookie banners are
// stripped. RSS descriptions are never used here.
//
// Robustness: per-URL cache, bounded retries, hard timeout.
// ─────────────────────────────────────────────────────────────

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// Some publishers (e.g. Reuters) return 401 to bare requests but serve the
// page to a realistic browser header set. These are standard navigation
// headers — not an attempt to defeat paywalls, only to look like a browser.
const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent": UA,
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Sec-Ch-Ua": '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": '"macOS"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Upgrade-Insecure-Requests": "1",
};

const TIMEOUT_MS = Number(process.env.PANORAMIC_FETCH_TIMEOUT_MS ?? 12000);
const MAX_RETRIES = Number(process.env.PANORAMIC_FETCH_RETRIES ?? 2); // total attempts = retries + 1
const MIN_CHARS = Number(process.env.PANORAMIC_MIN_ARTICLE_CHARS ?? 500);
// Extracted articles are effectively immutable; cache them longer than feeds.
const EXTRACT_TTL_MS = Number(process.env.PANORAMIC_EXTRACT_TTL_MIN ?? 360) * 60_000;
// news.google.com rate-limits bursts (returns 401). Resolve Google News URLs
// at low concurrency with spacing so we don't trip the limiter.
const GN_CONCURRENCY = Number(process.env.PANORAMIC_GN_CONCURRENCY ?? 2);
const GN_SPACING_MS = Number(process.env.PANORAMIC_GN_SPACING_MS ?? 250);

// Phrases that signal a boilerplate / consent / paywall wall rather than article body.
const BOILERPLATE_MARKERS = [
  "enable javascript",
  "please enable",
  "accept all cookies",
  "cookie policy",
  "we use cookies",
  "subscribe to continue",
  "sign in to read",
  "create a free account",
  "your privacy choices",
];

// ── networking ────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Tiny counting semaphore to bound concurrency for a specific host.
class Semaphore {
  private active = 0;
  private queue: (() => void)[] = [];
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }
}

const gnSemaphore = new Semaphore(GN_CONCURRENCY);

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      ...init,
      headers: { ...BROWSER_HEADERS, ...(init?.headers ?? {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}

// Fetch text with bounded retries + exponential backoff. Retries on
// network/timeout, 5xx, and any status in `softStatuses` (e.g. throttle codes).
async function fetchText(
  url: string,
  init?: RequestInit,
  softStatuses: number[] = [429]
): Promise<string> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetchWithTimeout(url, init);
      if (res.ok) return await res.text();
      // Retry rate-limit/server codes; treat other 4xx as hard failures.
      if (res.status < 500 && !softStatuses.includes(res.status)) {
        throw new Error(`HTTP ${res.status}`);
      }
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (attempt < MAX_RETRIES) {
      await sleep(400 * (attempt + 1));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

const fetchHtml = (url: string) => fetchText(url);

// ── Google News URL resolution ────────────────────────────────
// Google News RSS links are news.google.com redirect URLs that do NOT
// server-redirect. Resolve them to the real article URL via the public
// batchexecute endpoint (returns the canonical publisher URL).

function isGoogleNews(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith("news.google.com");
  } catch {
    return false;
  }
}

// news.google.com signals throttling with 401/429 under burst load; treat both
// as retryable here even though 401 is normally a hard error.
const GN_SOFT_STATUSES = [401, 403, 429];

async function resolveGoogleNewsInner(url: string): Promise<string> {
  const html = await fetchText(url, undefined, GN_SOFT_STATUSES).catch((e) => {
    throw new Error(`gn-GET: ${(e as Error).message}`);
  });
  const sig = html.match(/data-n-a-sg="([^"]+)"/);
  const ts = html.match(/data-n-a-ts="([^"]+)"/);
  const idPart = url.split("/articles/")[1];
  if (!sig || !ts || !idPart) {
    throw new Error("google-news: signature/timestamp not found");
  }
  const id = idPart.split("?")[0];
  const inner = `["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],"X","X",1,[1,1,1],1,1,null,0,0,null,0],"${id}",${ts[1]},"${sig[1]}"]`;
  const body =
    "f.req=" + encodeURIComponent(JSON.stringify([[["Fbv4je", inner]]]));

  const text = await fetchText(
    "https://news.google.com/_/DotsSplashUi/data/batchexecute",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body,
    },
    GN_SOFT_STATUSES
  ).catch((e) => {
    throw new Error(`gn-POST: ${(e as Error).message}`);
  });
  const m = text.match(/https?:\/\/(?!news\.google\.com)[^"\\]+/);
  if (!m) throw new Error("google-news: could not decode target URL");
  return m[0];
}

// Resolve under a low-concurrency throttle with inter-request spacing so we
// don't trip Google News' rate limiter.
async function resolveGoogleNews(url: string): Promise<string> {
  return gnSemaphore.run(async () => {
    const real = await resolveGoogleNewsInner(url);
    await sleep(GN_SPACING_MS);
    return real;
  });
}

async function resolveUrl(url: string): Promise<string> {
  return isGoogleNews(url) ? resolveGoogleNews(url) : url;
}

// ── extraction ────────────────────────────────────────────────

function looksBoilerplate(text: string): boolean {
  const lower = text.toLowerCase();
  const hits = BOILERPLATE_MARKERS.filter((m) => lower.includes(m)).length;
  // Short text that is dominated by consent/paywall language.
  return hits >= 2 && text.length < 1200;
}

function extractText(html: string, url: string): { text: string; title?: string } {
  // Silence noisy jsdom CSS/network warnings.
  const virtualConsole = new VirtualConsole();
  const dom = new JSDOM(html, { url, virtualConsole });
  try {
    const reader = new Readability(dom.window.document);
    const article = reader.parse();
    const raw = article?.textContent ?? "";
    const text = raw.replace(/\s+/g, " ").trim();
    return { text, title: article?.title ?? undefined };
  } finally {
    dom.window.close();
  }
}

// Public: turn a URL into clean full article text. Cached by URL.
export async function fetchFullArticle(url: string): Promise<ExtractResult> {
  const cacheKey = `extract:${url}`;
  const cached = cacheGet<ExtractResult>(cacheKey);
  if (cached) return cached;

  let result: ExtractResult;
  try {
    const resolvedUrl = await resolveUrl(url);
    const html = await fetchHtml(resolvedUrl);
    const { text } = extractText(html, resolvedUrl);

    if (!text || text.length < MIN_CHARS) {
      result = {
        status: "LOW_QUALITY_SOURCE",
        text: "",
        resolvedUrl,
        charCount: text.length,
        reason: `extracted ${text.length} chars (< ${MIN_CHARS})`,
      };
    } else if (looksBoilerplate(text)) {
      result = {
        status: "LOW_QUALITY_SOURCE",
        text: "",
        resolvedUrl,
        charCount: text.length,
        reason: "mostly boilerplate / consent wall",
      };
    } else {
      result = { status: "OK", text, resolvedUrl, charCount: text.length };
    }
  } catch (err) {
    result = {
      status: "FAILED",
      text: "",
      resolvedUrl: url,
      charCount: 0,
      reason: (err as Error).message,
    };
  }

  // Cache OK and LOW_QUALITY (stable); do NOT cache transient FAILED so a
  // flaky network error can be retried on the next run.
  if (result.status !== "FAILED") {
    cacheSet(cacheKey, result, EXTRACT_TTL_MS);
  }
  return result;
}
