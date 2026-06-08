# Panoramic

**An AI-powered news intelligence interface that compresses global geopolitical news into clear, unbiased, structured summaries.**

Panoramic does **not** rewrite or editorialize the news. It reads multiple reputable sources (Reuters, BBC, AP, CNN) via public RSS feeds, clusters them into a small fixed set of geopolitical topics, and uses an LLM to produce a strictly-compressed, structured briefing:

- **Neutral summary** — 5–10 factual bullets
- **Confirmed facts** — what's repeated across sources
- **How coverage differs** — framing/emphasis per outlet (described, never judged)
- **Timeline** — factual sequence of events
- **Uncertainty** — what's still unconfirmed

Plus differentiator features: a **consensus meter**, **contradiction detector**, **"Explain simply"** toggle, **"Compare source framing"** side-by-side view, and a one-click **audio briefing**.

---

## Stack

- **Next.js 14** (App Router) + **TypeScript**
- **Tailwind CSS** (light mode only, minimal)
- **API routes** for ingestion + analysis
- **LLM-agnostic**: Anthropic *or* OpenAI via env vars (interchangeable)
- **Browser Speech Synthesis** for audio (no key required)
- Deploy-ready for **Vercel**

## Architecture

RSS is a **URL index only** — full article text drives everything downstream.

```
RSS feeds ──► fetchAllItems          (headline + URL + source + timestamp ONLY)
                  │
                  ▼
            pick candidates           (title pre-bucket, capped per topic)
                  │
                  ▼
            fetchFullArticle(url)      ◄── per-URL cache
              • resolve Google News redirect URLs (Reuters/AP)
              • fetch HTML (browser headers, timeout, ≤2 retries)
              • Mozilla Readability → CLEAN full text (no nav/ads/cookie banners)
              • <500 chars or boilerplate ⇒ LOW_QUALITY_SOURCE (dropped)
              • failure ⇒ skip (never forward partial RSS text)
                  │
                  ▼
      Article[] (FULL TEXT) ──► clusterArticles (keyword heuristic, on full text)
                                          │
                                          ▼
                            getTopicAnalysis(topicId)  ◄── in-memory TTL cache
                                          │
                          ┌───────────────┴───────────────┐
                          ▼                                ▼
              LLM compression (strict prompt)     deterministic fallback
              + sanitize/validate output          (no key → extractive digest)
                          │
                          ▼
                  Structured TopicAnalysis  ──►  UI (topic page)
```

| Path | Role |
|------|------|
| `lib/sources.ts` | Public RSS feeds per outlet |
| `lib/rss.ts` | RSS as URL index: headline + URL + source + timestamp (no descriptions) |
| `lib/extract.ts` | **`fetchFullArticle(url)`** — Google News resolve, fetch, Readability, quality check, cache |
| `lib/ingest.ts` | Orchestrates RSS → full-text `Article[]` (concurrency-bounded, single-flight) |
| `lib/topics.ts` | The 5 fixed topics + clustering keywords |
| `lib/cluster.ts` | Heuristic keyword clustering (now over full text) |
| `lib/prompt.ts` | System + user prompt (the strict rules) |
| `lib/llm.ts` | Anthropic/OpenAI abstraction + JSON parsing |
| `lib/fallback.ts` | No-LLM extractive digest |
| `lib/analyze.ts` | Orchestrator + output sanitizer + cache |
| `app/api/*` | Topic previews + per-topic analysis endpoints |
| `app/page.tsx` | Homepage (topic cards) |
| `app/topic/[id]/page.tsx` | Topic briefing page |

### Ingestion pipeline (full-text)

RSS feeds only supply the **URL, headline, source, and timestamp**. For every
candidate URL, `fetchFullArticle()` retrieves the page and extracts clean body
text with Mozilla Readability, stripping navigation, ads, related links and
cookie banners. Articles that fail extraction, or come back under
`PANORAMIC_MIN_ARTICLE_CHARS` (default 500) or mostly boilerplate, are marked
`LOW_QUALITY_SOURCE` and **excluded** from clustering and summarization — no
partial RSS blurb is ever forwarded. All summaries, clustering, and the
"compare framing" view therefore run on real article content.

Robustness: per-URL caching (`PANORAMIC_EXTRACT_TTL_MIN`), bounded retries with
backoff, hard per-request timeouts, single-flight de-duplication of the shared
ingest, and a dedicated low-concurrency throttle for Google News URL resolution
(Reuters/AP links are `news.google.com` redirects decoded to the publisher URL).

> Homepage previews deliberately skip extraction and cluster on headlines only,
> so the landing page stays fast; full text is fetched when you open a topic.

## Setup

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env.local
# Add ANTHROPIC_API_KEY (recommended) or OPENAI_API_KEY.
# Leave both empty to run in deterministic fallback mode (no AI compression).

# 3. Run
npm run dev
# open http://localhost:3000
```

### Environment variables

See [`.env.example`](.env.example). Key ones:

| Var | Default | Notes |
|-----|---------|-------|
| `LLM_PROVIDER` | auto | `anthropic` or `openai` |
| `ANTHROPIC_API_KEY` | — | enables AI compression |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-6` | fast + cheap for summarization |
| `OPENAI_API_KEY` | — | alternative provider |
| `OPENAI_MODEL` | `gpt-4o-mini` | |
| `PANORAMIC_CACHE_MINUTES` | `30` | analysis cache TTL |
| `PANORAMIC_MAX_PER_FEED` | `25` | items pulled per feed |
| `PANORAMIC_ALLOW_FALLBACK` | `true` | `false` = require a key |

**No API key?** The app still runs: it serves a clearly-labeled deterministic headline digest from the live feeds. No hallucination, but no real compression either.

## Deploy (Vercel)

```bash
npm i -g vercel
vercel
```

Add `ANTHROPIC_API_KEY` (or `OPENAI_API_KEY`) in the Vercel project settings. Routes are `force-dynamic`; the in-memory cache is per warm instance (see `NOTES.md` for the production caching caveat).

## Product principles (non-negotiable)

- **No bias injection** — only what the sources say.
- **No hallucination** — missing info is stated as *"not confirmed in provided sources"*. Source names the model invents are stripped server-side.
- **Multi-source truth extraction is the point.** This is a compressed intelligence layer, not a news feed.

> Panoramic compresses; it does not report or verify. Always read the linked primary sources. See [`NOTES.md`](NOTES.md) for known design limitations around reliability and ethics.
