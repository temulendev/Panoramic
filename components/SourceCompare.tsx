"use client";

import { useState } from "react";
import type { SourceFraming } from "@/lib/types";

// "Compare source framing" toggle: side-by-side faithful compressions of the
// SAME event from each outlet present. Describes differences, never judges them.
export function SourceCompare({ framings }: { framings: SourceFraming[] }) {
  const [open, setOpen] = useState(false);

  if (framings.length === 0) return null;

  return (
    <div className="rounded-xl border border-line">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span className="text-sm font-semibold text-ink">
          Compare source framing
        </span>
        <span className="text-xs text-muted">
          {open ? "Hide" : `Show ${framings.length} outlets`} {open ? "▲" : "▼"}
        </span>
      </button>

      {open && (
        <div className="grid grid-cols-1 gap-3 border-t border-line p-4 sm:grid-cols-2">
          {framings.map((f) => (
            <div key={f.source} className="rounded-lg bg-wash p-3">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                {f.source}
              </div>
              <p className="text-sm leading-relaxed text-ink">{f.summary}</p>
            </div>
          ))}
          <p className="col-span-full pt-1 text-xs italic text-muted">
            These are faithful compressions of each outlet&apos;s own coverage.
            Differences in emphasis are described, not evaluated.
          </p>
        </div>
      )}
    </div>
  );
}
