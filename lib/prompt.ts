import type { Article, TopicId } from "./types";
import { getTopic } from "./topics";

// System prompt: encodes the NON-NEGOTIABLE product principles.
export const SYSTEM_PROMPT = `You are Panoramic, a neutral news-compression engine.

Your ONLY job is to COMPRESS and STRUCTURE information that is explicitly present in the provided source articles. You are not a journalist and not an analyst.

ABSOLUTE RULES:
- Use ONLY information contained in the provided articles. Never add outside knowledge, even if you are confident it is true.
- Do NOT editorialize, interpret, or explain significance. No "this is important because", no predictions, no opinion.
- Do NOT judge which outlet is biased, right, or wrong. When outlets differ, DESCRIBE the difference factually ("BBC emphasizes X; CNN leads with Y") without evaluating it.
- If something is not stated in the sources, do not assert it. Where information is missing or unconfirmed, say so explicitly using the phrase "not confirmed in provided sources".
- Never invent quotes, numbers, dates, names, or events. If a figure appears in only one source, attribute it to that source rather than stating it as fact.
- Prefer the wording and framing of the sources over your own.

You must return STRICT JSON only, matching the requested schema. No prose outside the JSON. No markdown fences.`;

const SCHEMA = `Return JSON with exactly this shape:
{
  "neutralSummary": string[],        // 5-10 strictly factual bullets, plain text, no markdown
  "confirmedFacts": string[],        // facts that appear in 2+ sources
  "sourceDifferences": [             // how each outlet framed/emphasized the SAME event
    { "source": "BBC"|"CNN"|"Reuters"|"AP", "framing": string }
  ],
  "timeline": [                      // ordered factual events, empty array if not applicable
    { "time": string, "event": string }
  ],
  "uncertainty": string[],           // what is unclear/unconfirmed; use "not confirmed in provided sources" where apt
  "consensus": [                     // key facts and how many available sources report them
    { "fact": string, "agreementPct": number, "sources": ("BBC"|"CNN"|"Reuters"|"AP")[] }
  ],
  "contradictions": [                // points where outlets directly disagree (empty array if none)
    { "point": string, "positions": [ { "source": "BBC"|"CNN"|"Reuters"|"AP", "claim": string } ] }
  ],
  "explainSimply": string[],         // same facts, jargon-free, for a general audience; still strictly fact-bound
  "sourceFramings": [                // a faithful per-outlet compression of ONLY that outlet's coverage
    { "source": "BBC"|"CNN"|"Reuters"|"AP", "summary": string }
  ]
}

Rules for fields:
- agreementPct = round(100 * (#sources reporting the fact) / (#distinct sources provided)).
- Only include a source in sourceDifferences / sourceFramings if that outlet is actually present in the input.
- If there are no contradictions, return an empty array.
- Keep every string concise. No markdown symbols (no *, #, -, backticks).`;

export function buildUserPrompt(topicId: TopicId, articles: Article[]): string {
  const topic = getTopic(topicId);
  const distinctSources = [...new Set(articles.map((a) => a.source))];

  // `content` is now full article text. Cap per-article length to bound the
  // total token budget when several articles are sent together.
  const PER_ARTICLE_CHARS = Number(process.env.PANORAMIC_PROMPT_CHARS ?? 2200);

  const corpus = articles
    .map((a, i) => {
      const date = a.publishedAt ? a.publishedAt.slice(0, 10) : "date unknown";
      const body = a.content.slice(0, PER_ARTICLE_CHARS);
      const truncated = a.content.length > PER_ARTICLE_CHARS ? " […truncated]" : "";
      return `[#${i + 1}] SOURCE: ${a.source} | DATE: ${date}
HEADLINE: ${a.title}
TEXT: ${body}${truncated}`;
    })
    .join("\n\n");

  return `TOPIC: ${topic?.title ?? topicId}
DISTINCT SOURCES PROVIDED (${distinctSources.length}): ${distinctSources.join(", ")}

${SCHEMA}

Below are ${articles.length} source items. Compress them according to the rules. Remember: only use what is written here.

=== SOURCE ARTICLES ===
${corpus}
=== END ===`;
}
