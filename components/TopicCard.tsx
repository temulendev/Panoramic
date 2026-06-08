import Link from "next/link";
import type { TopicPreview } from "@/lib/types";

export function TopicCard({ preview }: { preview: TopicPreview }) {
  return (
    <Link
      href={`/topic/${preview.id}`}
      className="group block rounded-xl border border-line bg-white p-5 transition hover:border-ink hover:shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">{preview.title}</h2>
        <span className="shrink-0 text-xs text-muted">
          {preview.articleCount} {preview.articleCount === 1 ? "article" : "articles"}
        </span>
      </div>

      <p className="mt-1 text-sm text-muted">{preview.blurb}</p>

      <div className="mt-4 border-t border-line pt-3">
        {preview.latestHeadline ? (
          <p className="text-sm leading-snug text-ink">
            <span className="font-medium text-muted">
              {preview.latestSource}:
            </span>{" "}
            {preview.latestHeadline}
          </p>
        ) : (
          <p className="text-sm italic text-muted">
            No current articles matched — check back shortly.
          </p>
        )}
      </div>

      {preview.sourcesPresent.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {preview.sourcesPresent.map((s) => (
            <span
              key={s}
              className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted"
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </Link>
  );
}
