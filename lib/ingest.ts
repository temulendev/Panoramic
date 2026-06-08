import { fetchAllItems } from "./rss";
import { fetchFullArticle } from "./extract";
import { clusterArticles } from "./cluster";
import { cacheGet, cacheSet, cacheTtlMs } from "./cache";
import { TOPIC_IDS } from "./topics";
import type { Article, RssItem } from "./types";

// ─────────────────────────────────────────────────────────────
// Ingestion orchestrator.
//
//   RSS index (URL only)
//     → pick candidates (title pre-bucket, bounded per topic)
//     → fetchFullArticle() for each (concurrency-limited)
//     → drop FAILED + LOW_QUALITY_SOURCE
//     → Article[] carrying CLEAN FULL TEXT
//
// The returned Article[] is what every downstream consumer (final clustering,
// summarization) uses. No partial RSS content is ever forwarded.
// ─────────────────────────────────────────────────────────────

const MAX_PER_TOPIC = Number(process.env.PANORAMIC_MAX_PER_TOPIC ?? 12);
const CONCURRENCY = Number(process.env.PANORAMIC_FETCH_CONCURRENCY ?? 6);

// Choose which URLs are worth the cost of a full fetch. We can only pre-filter
// on the headline (that's all RSS gives us), so we title-bucket and cap per
// topic. Final topic assignment still happens on full text downstream.
function pickCandidates(items: RssItem[]): RssItem[] {
  const byTopic = clusterArticles(items).byTopic;
  const picked = new Map<string, RssItem>();
  for (const id of TOPIC_IDS) {
    for (const item of byTopic[id].slice(0, MAX_PER_TOPIC)) {
      if (item.link) picked.set(item.link, item);
    }
  }
  return [...picked.values()];
}

// Simple bounded-concurrency map.
async function pool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );
  return results;
}

export interface IngestStats {
  candidates: number;
  ok: number;
  lowQuality: number;
  failed: number;
}

async function runIngest(): Promise<{ articles: Article[]; stats: IngestStats }> {
  const items = await fetchAllItems();
  const candidates = pickCandidates(items);

  const extracts = await pool(candidates, CONCURRENCY, (item) =>
    fetchFullArticle(item.link)
  );

  const articles: Article[] = [];
  const stats: IngestStats = {
    candidates: candidates.length,
    ok: 0,
    lowQuality: 0,
    failed: 0,
  };

  candidates.forEach((item, i) => {
    const ex = extracts[i];
    if (ex.status === "OK") {
      stats.ok++;
      articles.push({
        title: item.title,
        link: item.link,
        source: item.source,
        publishedAt: item.publishedAt,
        content: ex.text, // CLEAN FULL ARTICLE TEXT
        quality: "OK",
        resolvedUrl: ex.resolvedUrl,
      });
    } else if (ex.status === "LOW_QUALITY_SOURCE") {
      stats.lowQuality++;
      console.warn(`[panoramic] LOW_QUALITY_SOURCE skipped: ${item.source} ${item.link} (${ex.reason})`);
    } else {
      stats.failed++;
      console.warn(`[panoramic] extraction FAILED, skipped: ${item.source} ${item.link} (${ex.reason})`);
    }
  });

  const bySource = articles.reduce<Record<string, number>>((m, a) => {
    m[a.source] = (m[a.source] ?? 0) + 1;
    return m;
  }, {});
  console.info(
    `[panoramic] ingest: ${stats.ok} ok / ${stats.lowQuality} low-quality / ${stats.failed} failed of ${stats.candidates} candidates | ok by source: ${JSON.stringify(bySource)}`
  );
  return { articles, stats };
}

// Single-flight guard: concurrent callers (e.g. analysis + article list on the
// same request) share ONE ingest run instead of stampeding the feeds/extractor.
let inFlight: Promise<Article[]> | null = null;

// Public: the full-text article corpus, cached and shared across all topics.
export async function ingestArticles(): Promise<Article[]> {
  const key = "ingest:articles";
  const cached = cacheGet<Article[]>(key);
  if (cached) return cached;
  if (inFlight) return inFlight;

  inFlight = runIngest()
    .then(({ articles }) => {
      cacheSet(key, articles, cacheTtlMs());
      return articles;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
