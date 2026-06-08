// Shared types for Panoramic.

export type TopicId =
  | "iran-middle-east"
  | "russia-ukraine"
  | "global-economy"
  | "us-politics"
  | "global-crises";

export interface Topic {
  id: TopicId;
  title: string;
  blurb: string;
  // Keywords used for heuristic clustering. Lowercase.
  keywords: string[];
}

export type SourceName = "Reuters" | "BBC" | "AP" | "CNN";

// What RSS is now allowed to provide: URL discovery + metadata ONLY.
// RSS descriptions / summaries are intentionally absent — they must never
// flow downstream into clustering or summarization.
export interface RssItem {
  title: string; // headline
  link: string; // article URL (may be a Google News redirect; resolved later)
  source: SourceName;
  publishedAt: string | null; // ISO string (timestamp)
}

export type ArticleQuality = "OK" | "LOW_QUALITY_SOURCE";

export type ExtractStatus = "OK" | "LOW_QUALITY_SOURCE" | "FAILED";

export interface ExtractResult {
  status: ExtractStatus;
  // CLEAN, full article text (boilerplate stripped). Empty on FAILED.
  text: string;
  resolvedUrl: string; // the real article URL after redirect resolution
  charCount: number;
  reason?: string; // why it failed / was downgraded
}

export interface Article {
  title: string;
  link: string;
  source: SourceName;
  publishedAt: string | null; // ISO string
  // CLEAN, full article body extracted by the readability layer.
  // NOTE: this is full article text — never an RSS blurb.
  content: string;
  quality: ArticleQuality;
  resolvedUrl?: string;
}

// ── Structured LLM output ─────────────────────────────────────

export interface SourceDifference {
  source: SourceName;
  framing: string; // how this outlet framed/emphasized the event
}

export interface TimelineEntry {
  time: string; // a date or relative marker as stated in sources
  event: string;
}

export interface ConsensusItem {
  fact: string;
  agreementPct: number; // 0-100, share of available sources that report it
  sources: SourceName[];
}

export interface Contradiction {
  point: string; // what the outlets disagree on
  positions: { source: SourceName; claim: string }[];
}

export interface SourceFraming {
  source: SourceName;
  summary: string; // faithful compression of THIS outlet's coverage
}

export interface TopicAnalysis {
  topicId: TopicId;
  generatedAt: string; // ISO
  articleCount: number;
  sourcesPresent: SourceName[];

  neutralSummary: string[]; // 5-10 strictly factual bullets
  confirmedFacts: string[]; // repeated across multiple sources
  sourceDifferences: SourceDifference[];
  timeline: TimelineEntry[];
  uncertainty: string[]; // unclear / unconfirmed

  // Differentiator features
  consensus: ConsensusItem[];
  contradictions: Contradiction[];
  explainSimply: string[]; // jargon-free, still fact-bound
  sourceFramings: SourceFraming[]; // side-by-side per-outlet compression

  // Provenance / honesty
  usedLLM: boolean; // false => deterministic extractive fallback
  notice?: string; // any caveat shown to the user
}

export interface TopicPreview {
  id: TopicId;
  title: string;
  blurb: string;
  latestHeadline: string | null;
  latestSource: SourceName | null;
  articleCount: number;
  sourcesPresent: SourceName[];
}
