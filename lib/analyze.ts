import { fetchAllItems } from "./rss";
import { ingestArticles } from "./ingest";
import { clusterArticles } from "./cluster";
import { resolveLLM, callLLM, parseJSON } from "./llm";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt";
import { fallbackAnalysis } from "./fallback";
import { cacheGet, cacheSet, cacheTtlMs } from "./cache";
import { TOPICS } from "./topics";
import type {
  Article,
  SourceName,
  TopicAnalysis,
  TopicId,
  TopicPreview,
} from "./types";

const VALID_SOURCES: SourceName[] = ["Reuters", "BBC", "AP", "CNN"];

// Coerce/validate raw LLM JSON into a safe TopicAnalysis. Drops any source
// names the model invented and clamps numbers — a guard against hallucination.
function sanitize(
  raw: any,
  topicId: TopicId,
  articles: Article[],
  model: string
): TopicAnalysis {
  const present = [...new Set(articles.map((a) => a.source))] as SourceName[];
  const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
  const str = (v: any): string => (typeof v === "string" ? v : String(v ?? ""));
  const keepSource = (s: any): s is SourceName =>
    VALID_SOURCES.includes(s) && present.includes(s);

  return {
    topicId,
    generatedAt: new Date().toISOString(),
    articleCount: articles.length,
    sourcesPresent: present,
    neutralSummary: arr(raw?.neutralSummary).map(str).filter(Boolean).slice(0, 10),
    confirmedFacts: arr(raw?.confirmedFacts).map(str).filter(Boolean),
    sourceDifferences: arr(raw?.sourceDifferences)
      .filter((d) => keepSource(d?.source))
      .map((d) => ({ source: d.source as SourceName, framing: str(d.framing) })),
    timeline: arr(raw?.timeline)
      .map((t) => ({ time: str(t?.time), event: str(t?.event) }))
      .filter((t) => t.event),
    uncertainty: arr(raw?.uncertainty).map(str).filter(Boolean),
    consensus: arr(raw?.consensus).map((c) => ({
      fact: str(c?.fact),
      agreementPct: Math.max(0, Math.min(100, Math.round(Number(c?.agreementPct) || 0))),
      sources: arr(c?.sources).filter(keepSource),
    })).filter((c) => c.fact),
    contradictions: arr(raw?.contradictions)
      .map((c) => ({
        point: str(c?.point),
        positions: arr(c?.positions)
          .filter((p) => keepSource(p?.source))
          .map((p) => ({ source: p.source as SourceName, claim: str(p.claim) })),
      }))
      .filter((c) => c.point && c.positions.length),
    explainSimply: arr(raw?.explainSimply).map(str).filter(Boolean),
    sourceFramings: arr(raw?.sourceFramings)
      .filter((f) => keepSource(f?.source))
      .map((f) => ({ source: f.source as SourceName, summary: str(f.summary) })),
    usedLLM: true,
    notice: `AI-compressed with ${model}. Content is restricted to the linked source articles.`,
  };
}

async function buildAnalysis(topicId: TopicId, articles: Article[]): Promise<TopicAnalysis> {
  if (articles.length === 0) {
    return {
      topicId,
      generatedAt: new Date().toISOString(),
      articleCount: 0,
      sourcesPresent: [],
      neutralSummary: [],
      confirmedFacts: [],
      sourceDifferences: [],
      timeline: [],
      uncertainty: ["No articles matched this topic in the latest feed pull."],
      consensus: [],
      contradictions: [],
      explainSimply: [],
      sourceFramings: [],
      usedLLM: false,
      notice: "No current articles for this topic. Try again later.",
    };
  }

  const cfg = resolveLLM();
  const allowFallback = (process.env.PANORAMIC_ALLOW_FALLBACK ?? "true") !== "false";

  if (cfg.provider === null) {
    if (!allowFallback) {
      throw new Error("No LLM provider configured and fallback is disabled.");
    }
    return fallbackAnalysis(topicId, articles);
  }

  // Cap how many articles we send to keep prompts bounded.
  const forLLM = articles.slice(0, 18);
  try {
    const raw = await callLLM(SYSTEM_PROMPT, buildUserPrompt(topicId, forLLM), cfg);
    const parsed = parseJSON<any>(raw);
    return sanitize(parsed, topicId, forLLM, cfg.model);
  } catch (err) {
    console.warn(`[panoramic] LLM analysis failed for ${topicId}:`, (err as Error).message);
    if (!allowFallback) throw err;
    const fb = fallbackAnalysis(topicId, articles);
    fb.notice = `AI compression unavailable (${(err as Error).message}). Showing extractive fallback. ` + fb.notice;
    return fb;
  }
}

// Public: analysis for one topic, cached.
export async function getTopicAnalysis(topicId: TopicId): Promise<TopicAnalysis> {
  const key = `analysis:${topicId}`;
  const cached = cacheGet<TopicAnalysis>(key);
  if (cached) return cached;

  // Full-text corpus (RSS → readability extraction), then cluster on full text.
  const articles = await ingestArticles();
  const clustered = clusterArticles(articles).byTopic[topicId] ?? [];
  const analysis = await buildAnalysis(topicId, clustered);
  cacheSet(key, analysis, cacheTtlMs());
  return analysis;
}

// Public: the clustered full-text articles for a topic (for the "sources" list).
export async function getTopicArticles(topicId: TopicId): Promise<Article[]> {
  const key = `articles:${topicId}`;
  const cached = cacheGet<Article[]>(key);
  if (cached) return cached;
  const articles = await ingestArticles();
  const clustered = clusterArticles(articles).byTopic[topicId] ?? [];
  cacheSet(key, clustered, cacheTtlMs());
  return clustered;
}

// Public: lightweight previews for the homepage (NO LLM, NO full-text fetch).
// Clusters the RSS URL index on headlines only — just enough to show the
// latest headline per topic without paying the article-extraction cost.
export async function getTopicPreviews(): Promise<TopicPreview[]> {
  const key = "previews:all";
  const cached = cacheGet<TopicPreview[]>(key);
  if (cached) return cached;

  const items = await fetchAllItems();
  const clustered = clusterArticles(items).byTopic;

  const previews: TopicPreview[] = TOPICS.map((t) => {
    const list = clustered[t.id] ?? [];
    const latest = list[0] ?? null;
    return {
      id: t.id,
      title: t.title,
      blurb: t.blurb,
      latestHeadline: latest?.title ?? null,
      latestSource: latest?.source ?? null,
      articleCount: list.length,
      sourcesPresent: [...new Set(list.map((a) => a.source))],
    };
  });

  cacheSet(key, previews, cacheTtlMs());
  return previews;
}
