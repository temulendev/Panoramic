import Link from "next/link";
import { notFound } from "next/navigation";
import { getTopic } from "@/lib/topics";
import { getTopicAnalysis, getTopicArticles } from "@/lib/analyze";
import { toSpeech } from "@/lib/clean";
import type { TopicId } from "@/lib/types";
import { PlaySummary } from "@/components/PlaySummary";
import { SummaryToggle } from "@/components/SummaryToggle";
import { SourceCompare } from "@/components/SourceCompare";
import { ConsensusMeter } from "@/components/ConsensusMeter";
import { Section, BulletList } from "@/components/Section";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const diff = Date.now() - Date.parse(iso);
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return "just now";
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default async function TopicPage({
  params,
}: {
  params: { id: string };
}) {
  const topic = getTopic(params.id);
  if (!topic) notFound();

  const [analysis, articles] = await Promise.all([
    getTopicAnalysis(topic.id as TopicId),
    getTopicArticles(topic.id as TopicId),
  ]);

  const speechText = toSpeech([
    `${topic.title}. Neutral briefing.`,
    ...analysis.neutralSummary,
  ]);

  return (
    <main className="mx-auto max-w-reading px-5 py-10">
      <Link href="/" className="text-sm text-muted hover:text-ink">
        ← Panoramic
      </Link>

      {/* Title + audio */}
      <header className="mt-4 mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          {topic.title}
        </h1>
        <p className="mt-1 text-sm text-muted">{topic.blurb}</p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {analysis.neutralSummary.length > 0 && (
            <PlaySummary text={speechText} />
          )}
          <span className="text-xs text-muted">
            {analysis.articleCount} articles · {analysis.sourcesPresent.join(", ") || "no sources"}
          </span>
        </div>

        {analysis.notice && (
          <p className="mt-3 rounded-lg border border-line bg-wash p-3 text-xs text-muted">
            {analysis.usedLLM ? "ⓘ " : "⚠ "}
            {analysis.notice}
          </p>
        )}
      </header>

      <div className="space-y-5">
        {/* 1. Neutral summary (with Explain simply toggle) */}
        <section className="rounded-xl border border-line bg-white p-5">
          <SummaryToggle
            neutral={analysis.neutralSummary}
            simple={analysis.explainSimply}
          />
        </section>

        {/* Compare source framing toggle */}
        <SourceCompare framings={analysis.sourceFramings} />

        {/* 2. Confirmed facts */}
        <Section
          title="Confirmed across sources"
          subtitle="Facts reported by two or more outlets."
        >
          <BulletList items={analysis.confirmedFacts} />
        </Section>

        {/* Consensus meter */}
        {analysis.consensus.length > 0 && (
          <Section
            title="Consensus meter"
            subtitle="Share of available sources reporting each key fact."
          >
            <ConsensusMeter items={analysis.consensus} />
          </Section>
        )}

        {/* 3. Source differences */}
        {analysis.sourceDifferences.length > 0 && (
          <Section
            title="How coverage differs"
            subtitle="Differences in framing or emphasis — described, not judged."
          >
            <ul className="space-y-3">
              {analysis.sourceDifferences.map((d, i) => (
                <li key={i} className="text-[15px] leading-relaxed text-ink">
                  <span className="font-medium text-muted">{d.source}: </span>
                  {d.framing}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Contradiction detector */}
        {analysis.contradictions.length > 0 && (
          <Section
            title="Contradictions detected"
            subtitle="Points where outlets directly disagree."
          >
            <div className="space-y-4">
              {analysis.contradictions.map((c, i) => (
                <div key={i}>
                  <p className="text-sm font-medium text-ink">{c.point}</p>
                  <ul className="mt-1 space-y-1">
                    {c.positions.map((p, j) => (
                      <li key={j} className="text-sm text-muted">
                        <span className="font-medium">{p.source}:</span> {p.claim}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* 4. Timeline */}
        {analysis.timeline.length > 0 && (
          <Section title="Timeline" subtitle="Factual sequence as stated in sources.">
            <ol className="space-y-3 border-l border-line pl-4">
              {analysis.timeline.map((t, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-ink" />
                  <div className="text-xs font-medium text-muted">{t.time}</div>
                  <div className="text-[15px] text-ink">{t.event}</div>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {/* 5. Uncertainty */}
        <Section
          title="Uncertainty & missing information"
          subtitle="What is still unclear or unconfirmed."
        >
          <BulletList items={analysis.uncertainty} />
        </Section>

        {/* Source articles */}
        <Section title="Source articles" subtitle="Read the primary reporting.">
          {articles.length === 0 ? (
            <p className="text-sm italic text-muted">No articles in this batch.</p>
          ) : (
            <ul className="divide-y divide-line">
              {articles.map((a, i) => (
                <li key={i} className="py-2.5">
                  <a
                    href={a.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[15px] text-ink underline-offset-2 hover:underline"
                  >
                    {a.title}
                  </a>
                  <div className="mt-0.5 text-xs text-muted">
                    {a.source}
                    {a.publishedAt ? ` · ${timeAgo(a.publishedAt)}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <footer className="mt-10 border-t border-line pt-5 text-xs text-muted">
        Panoramic compresses reporting from the sources above; it does not
        independently verify claims. Generated {new Date(analysis.generatedAt).toLocaleString()}.
      </footer>
    </main>
  );
}
