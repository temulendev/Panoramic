import type {
  Article,
  SourceName,
  TopicAnalysis,
  TopicId,
} from "./types";

// Deterministic, NON-LLM extractive analysis.
// Used when no API key is configured. It does NOT generate prose — it only
// rearranges/labels what is in the feeds, so it cannot hallucinate. It is
// clearly marked as a fallback so users are never misled about its origin.

function topTermsAcross(articles: Article[]): { term: string; count: number; sources: Set<SourceName> }[] {
  const STOP = new Set([
    "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for",
    "with", "as", "by", "at", "from", "is", "are", "was", "were", "be",
    "has", "have", "had", "it", "its", "that", "this", "these", "those",
    "after", "over", "amid", "says", "say", "said", "new", "more", "than",
    "will", "would", "could", "his", "her", "their", "they", "he", "she",
    // Outlet names — never count these as shared "facts".
    "reuters", "news", "bbc", "cnn", "apnews",
  ]);
  const map = new Map<string, { count: number; sources: Set<SourceName> }>();
  for (const a of articles) {
    const words = a.title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w));
    const uniq = new Set(words);
    for (const w of uniq) {
      const cur = map.get(w) ?? { count: 0, sources: new Set<SourceName>() };
      cur.count += 1;
      cur.sources.add(a.source);
      map.set(w, cur);
    }
  }
  return [...map.entries()]
    .map(([term, v]) => ({ term, count: v.count, sources: v.sources }))
    .sort((x, y) => y.count - x.count);
}

export function fallbackAnalysis(topicId: TopicId, articles: Article[]): TopicAnalysis {
  const distinct = [...new Set(articles.map((a) => a.source))] as SourceName[];
  const recent = articles.slice(0, 8);

  // Neutral summary = the most recent distinct headlines, attributed.
  const neutralSummary = recent.map(
    (a) => `${a.source} reports: ${a.title}`
  );

  // Confirmed facts = terms that appear in headlines from 2+ distinct sources.
  const terms = topTermsAcross(articles);
  const confirmedFacts = terms
    .filter((t) => t.sources.size >= 2)
    .slice(0, 6)
    .map((t) => `Multiple outlets (${[...t.sources].join(", ")}) reference "${t.term}".`);

  const sourceDifferences = distinct.map((src) => {
    const first = articles.find((a) => a.source === src);
    return {
      source: src,
      framing: first ? `Leads with: "${first.title}"` : "No items in this batch.",
    };
  });

  const consensus = terms
    .filter((t) => t.sources.size >= 1)
    .slice(0, 6)
    .map((t) => ({
      fact: `Coverage references "${t.term}"`,
      agreementPct: distinct.length ? Math.round((t.sources.size / distinct.length) * 100) : 0,
      sources: [...t.sources],
    }));

  const sourceFramings = distinct.map((src) => {
    const items = articles.filter((a) => a.source === src).slice(0, 4);
    return {
      source: src,
      summary: items.map((a) => a.title).join(" • ") || "No items.",
    };
  });

  return {
    topicId,
    generatedAt: new Date().toISOString(),
    articleCount: articles.length,
    sourcesPresent: distinct,
    neutralSummary,
    confirmedFacts: confirmedFacts.length
      ? confirmedFacts
      : ["Not enough overlap across sources to confirm shared facts in this batch."],
    sourceDifferences,
    timeline: [],
    uncertainty: [
      "This is a deterministic headline digest, not an AI-compressed analysis (no LLM key configured).",
      "Full-text framing comparison and timeline reconstruction are not available in fallback mode.",
    ],
    consensus,
    contradictions: [],
    explainSimply: recent.slice(0, 5).map((a) => a.title),
    sourceFramings,
    usedLLM: false,
    notice:
      "Fallback mode: showing an extractive headline digest from the live feeds. Set ANTHROPIC_API_KEY or OPENAI_API_KEY for full AI compression.",
  };
}
