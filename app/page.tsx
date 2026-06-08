import { getTopicPreviews } from "@/lib/analyze";
import { TopicCard } from "@/components/TopicCard";
import type { TopicPreview } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  let previews: TopicPreview[];
  let error: string | null = null;
  try {
    previews = await getTopicPreviews();
  } catch (err) {
    error = (err as Error).message;
    previews = [];
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
      <header className="mb-10">
        <h1 className="text-5xl font-bold tracking-tight text-ink sm:text-6xl">
          Panoramic
        </h1>
        <p className="mt-3 max-w-reading text-base text-muted">
          A compressed intelligence layer over global news. Panoramic reads
          multiple reputable sources and shows you what is happening, what is
          confirmed, and how outlets differ — without rewriting or editorializing
          the news.
        </p>
      </header>

      {error && (
        <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Could not load live feeds: {error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {previews.map((p) => (
          <TopicCard key={p.id} preview={p} />
        ))}
      </section>

      <footer className="mt-12 border-t border-line pt-6 text-xs text-muted">
        Panoramic compresses; it does not report. Always read the linked primary
        sources. Summaries are restricted to the provided articles and may lag
        or miss developments.
      </footer>
    </main>
  );
}
