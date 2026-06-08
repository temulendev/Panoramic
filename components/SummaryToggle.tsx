"use client";

import { useState } from "react";

// Toggles the Neutral Summary between its factual form and the
// "Explain simply" (jargon-free, still fact-bound) rewrite.
export function SummaryToggle({
  neutral,
  simple,
}: {
  neutral: string[];
  simple: string[];
}) {
  const [simpleMode, setSimpleMode] = useState(false);
  const hasSimple = simple.length > 0;
  const bullets = simpleMode && hasSimple ? simple : neutral;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">
          {simpleMode ? "Explained simply" : "Neutral summary"}
        </h3>
        {hasSimple && (
          <button
            onClick={() => setSimpleMode((v) => !v)}
            className="rounded-full border border-line px-3 py-1 text-xs text-ink transition hover:border-ink"
          >
            {simpleMode ? "Show standard" : "Explain simply"}
          </button>
        )}
      </div>

      {bullets.length === 0 ? (
        <p className="text-sm italic text-muted">
          Not confirmed in provided sources.
        </p>
      ) : (
        <ul className="space-y-2">
          {bullets.map((b, i) => (
            <li key={i} className="flex gap-2 text-[15px] leading-relaxed text-ink">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
