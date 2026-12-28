/** Placeholder blocks shown while customer pages load (replaces a bare "Loading…" line). */
export function ListSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} className="max-w-xl mx-auto w-full px-4 sm:px-6 py-6 space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="rounded-2xl bg-white border border-border-subtle p-4 space-y-3 animate-pulse">
          <div className="h-4 w-1/3 rounded bg-surface-muted" />
          <div className="h-3 w-2/3 rounded bg-surface-muted" />
          <div className="h-3 w-1/2 rounded bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}
