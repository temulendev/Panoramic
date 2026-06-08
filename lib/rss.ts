import Parser from "rss-parser";
import { SOURCES } from "./sources";
import { stripHtml } from "./clean";
import type { RssItem, SourceName } from "./types";

// ─────────────────────────────────────────────────────────────
// RSS is now a URL INDEX only.
//
// It provides exactly four fields per item: headline, article URL, source,
// timestamp. RSS <description>/<content>/<summary> are deliberately ignored
// and never returned — full article text comes from lib/extract.ts instead.
// ─────────────────────────────────────────────────────────────

const parser = new Parser({
  timeout: 10000,
  headers: { "User-Agent": "Panoramic/0.1 (news intelligence MVP)" },
});

const MAX_PER_FEED = Number(process.env.PANORAMIC_MAX_PER_FEED ?? 25);

// Google News RSS appends " - Publisher" to every headline. Strip it so it
// doesn't pollute clustering, summaries, or TTS.
function stripPublisherSuffix(title: string): string {
  return title.replace(/\s+-\s+(Reuters|AP News|AP|BBC|CNN)\s*$/i, "").trim();
}

async function fetchFeed(url: string, source: SourceName): Promise<RssItem[]> {
  try {
    const feed = await parser.parseURL(url);
    return (feed.items ?? [])
      .slice(0, MAX_PER_FEED)
      .map((item) => ({
        title: stripPublisherSuffix(stripHtml(item.title ?? "")).slice(0, 300),
        link: item.link ?? "",
        source,
        publishedAt:
          item.isoDate ??
          (item.pubDate ? new Date(item.pubDate).toISOString() : null),
        // NOTE: intentionally NO content/description — RSS is URL discovery only.
      }));
  } catch (err) {
    console.warn(`[panoramic] feed failed: ${source} ${url}`, (err as Error).message);
    return [];
  }
}

// Fetch every configured feed in parallel and return a flat, de-duplicated
// index of items (URL + metadata only).
export async function fetchAllItems(): Promise<RssItem[]> {
  const jobs: Promise<RssItem[]>[] = [];
  for (const s of SOURCES) {
    for (const url of s.feeds) {
      jobs.push(fetchFeed(url, s.source));
    }
  }
  const results = await Promise.all(jobs);
  const all = results.flat().filter((a) => a.title && a.link);

  // De-dupe by normalized title (shallow wire-dup guard at the index level).
  const seen = new Set<string>();
  const deduped: RssItem[] = [];
  for (const a of all) {
    const key = a.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(a);
  }
  return deduped;
}
