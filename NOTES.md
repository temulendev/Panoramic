# NOTES — design flaws & honest limitations

A standing ledger of where Panoramic's design is weak or risky, kept deliberately
candid. Panoramic's whole pitch is "clarity without distortion," so the failure
modes that matter most are the ones that quietly *reintroduce* distortion while
looking clean and authoritative.

## Reliability

1. **Feed coverage ≠ ground truth.** We pull a handful of RSS feeds. Reuters and
   AP here are sourced via Google News RSS mirrors (their first-party feeds are
   flaky); BBC/CNN are first-party. If a feed is down, that outlet silently drops
   out of the comparison and the UI just shows fewer sources — the *absence* of an
   outlet is not surfaced as a caveat. "Confirmed across sources" can therefore
   mean "confirmed across the 2 feeds that happened to respond."

2. **~~RSS gives headlines + blurbs, not full articles.~~ FIXED.** Ingestion now
   uses RSS as a URL index only and fetches the full article body per URL with a
   readability parser (`lib/extract.ts` / `lib/ingest.ts`); clustering and
   summarization run on full text. Remaining caveats from this approach are
   tracked in items 17–20 below.

3. **Keyword clustering is crude.** Articles are bucketed by keyword hits. This
   mis-files ambiguous stories (e.g. an oil story about Iran), drops stories that
   don't match any keyword, and cannot tell two *different* events within one
   topic apart — so the LLM may "compress" articles about unrelated events into a
   single false narrative. There is no event-level clustering, only topic-level.

4. **No deduplication of syndicated content.** Many outlets run the same wire copy.
   Title-based de-dup is shallow; near-identical stories from one wire can inflate
   the apparent "consensus" (N outlets agreeing may be N copies of one AP story).

5. **Consensus percentages are shallow proxies.** In LLM mode, agreement is the
   model's judgment of "how many sources report this fact" over *available*
   sources; in fallback mode it's keyword co-occurrence. Neither is a real
   epistemic confidence measure, but a precise "%" *looks* like one. This is a
   presentation risk: false precision.

6. **In-memory cache is per-instance.** On Vercel/serverless, each warm lambda has
   its own cache, so different users can see different cached analyses, and cold
   starts re-fetch + re-summarize. For production, move the cache to Redis/KV and
   add a scheduled refresh job rather than on-demand generation.

7. **LLM JSON can still drift.** We parse tolerantly and sanitize (clamp numbers,
   drop invented source names), but malformed output falls back to the extractive
   digest. We don't currently retry or repair, so a bad generation degrades silently.

8. **No automated tests.** Clustering, sanitization, and prompt behavior are
   untested. Regressions in the strictness rules wouldn't be caught.

## Morality / ethics

9. **"Unbiased" is a claim we cannot fully keep.** Source *selection* is itself
   editorial: four Western, English-language outlets (Reuters, BBC, AP, CNN).
   Any consensus they share is a *Western-press* consensus, not a global one. The
   UI says "confirmed across sources" without disclosing that the source set is
   narrow and culturally situated. This is the most important ethical caveat and is
   only partly surfaced in footers.

10. **Compression is editorializing in disguise.** Choosing which 5–10 bullets
    survive *is* an editorial act, even with a strict prompt. "Neutral summary"
    overstates the neutrality; omission is a form of framing. We mitigate with the
    prompt and the "missing information" section, but cannot eliminate it.

11. **Automation bias / false authority.** A clean, structured, confident UI with
    percentages and an audio "briefing" voice invites users to trust it *more* than
    raw news, which is the opposite of warranted. The audio especially strips
    nuance and attribution. We add disclaimers, but the medium fights them.

12. **No correction/accountability loop.** If a summary is wrong (model error,
    misclustering, a since-retracted story), there's no flagging, no versioning,
    and no way for a user to see that an earlier briefing was corrected. News gets
    retracted; our cached compressions don't.

13. **Sensitive, high-stakes domains.** These are active conflicts and disasters
    where errors cause real harm (casualty figures, attribution of attacks). An MVP
    that compresses teasers about these events should not be used for decisions, and
    we should resist any framing that suggests otherwise.

## Hidden / under-communicated information

14. **Fallback vs. AI mode is shown but easy to miss.** The deterministic digest is
    labeled, but a casual user may not register that "no AI compression happened
    here." The two modes look structurally similar.

15. **Recency/staleness isn't prominent.** Cache TTL means a briefing can be up to
    `PANORAMIC_CACHE_MINUTES` old (plus feed lag), shown only in a small footer
    timestamp. For fast-moving events that gap matters.

16. **We don't show what was dropped.** Articles that didn't cluster, or sources
    that failed to load, are invisible. The user sees a confident picture with no
    indication of its blind spots — arguably the core honesty gap for a tool whose
    selling point is completeness ("Panoramic"). This is now *worse* in one way:
    full-text extraction silently drops articles that fail to fetch or come back
    low-quality (item 17), so a source can vanish from a topic with no user-facing
    signal. The ingest logs the drops server-side, but the UI doesn't surface them.

## Full-text ingestion caveats (added with the extraction upgrade)

17. **Extraction is lossy and silently drops sources.** Publishers that block
    server-side fetches, paywall the body, or render via JS can fail Readability
    and are skipped. We deliberately skip rather than fall back to the RSS blurb
    (correct for fidelity), but it means coverage is now contingent on who lets us
    read them — a *systematic*, invisible source bias, not random noise.

18. **Browser-like request headers to bypass bot walls are ethically grey.** Some
    outlets (e.g. Reuters) return 401 to bare requests and 200 only to a realistic
    browser header set, which `lib/extract.ts` sends. This reads publicly-served
    article HTML (no paywall circumvention, no login), but it does work around a
    publisher's bot screen and may conflict with their Terms of Service / robots
    expectations. A production deployment should review each outlet's ToS, prefer
    official APIs/licensing, and identify the crawler honestly.

19. **Google News URL decoding is brittle.** Reuters/AP links are `news.google.com`
    redirects decoded via an undocumented `batchexecute` call. Google can change
    this at any time, and it rate-limits bursts (hence the throttle). If it breaks,
    those two wires silently drop out — re-introducing the Western-consensus skew
    of item 9 in an unpredictable way. Direct publisher feeds would be more honest.

20. **Title-based candidate selection bounds cost but can miss stories.** To cap
    how many pages we fetch, candidates are pre-bucketed by *headline* keyword
    before full-text fetch. An article whose headline matches no topic keyword is
    never fetched, even if its body is on-topic — so the "cluster on full text"
    guarantee only holds among articles we chose to fetch. Cold-start latency also
    rises (full extraction takes ~10–20s before the first cache fill).

## If taken beyond MVP — priority fixes

- Prefer **official publisher APIs / licensed feeds** over header-spoofed fetches and Google News decoding; review each outlet's ToS.
- Surface **dropped/failed/low-quality sources in the UI**, not just server logs (directly addresses items 16–17).
- **Event-level** clustering (embeddings) instead of topic-only keyword buckets.
- **Broaden + disclose** the source set (incl. non-Western outlets) and label its limits in-product, not just in the footer.
- Surface **coverage gaps explicitly**: which expected sources failed/are missing.
- Move caching to **shared KV** + scheduled refresh; add generation **provenance/versioning** and a correction path.
- Add **tests** for clustering and the output sanitizer, and an eval harness for prompt-rule adherence (no-hallucination, no-editorializing).
