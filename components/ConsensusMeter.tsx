import type { ConsensusItem } from "@/lib/types";

// Consensus meter: for each key fact, what share of available sources report it.
export function ConsensusMeter({ items }: { items: ConsensusItem[] }) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={i}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-ink">{item.fact}</span>
            <span className="shrink-0 text-xs font-medium text-muted">
              {item.agreementPct}%
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-ink"
              style={{ width: `${item.agreementPct}%` }}
            />
          </div>
          {item.sources.length > 0 && (
            <div className="mt-1 text-[11px] text-muted">
              {item.sources.join(", ")}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
