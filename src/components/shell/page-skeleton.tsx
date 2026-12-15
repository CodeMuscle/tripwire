/** The loading frame of a page: its title, a line of intro and panels shaped like what is coming. */
export function PageSkeleton({ panels = [220, 320], label = "Loading" }: { panels?: number[]; label?: string }) {
  return (
    <div className="space-y-8 pt-10" aria-busy="true" aria-label={label}>
      <div className="max-w-[65ch] space-y-3">
        <div className="skeleton h-10 w-2/3" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-4/5" />
      </div>
      {panels.map((h, i) => (
        <div key={i} className="panel space-y-3" style={{ minHeight: h }}>
          <div className="skeleton h-6 w-48" />
          <div className="skeleton h-4 w-full max-w-xl" />
          <div className="skeleton h-4 w-3/4 max-w-lg" />
        </div>
      ))}
    </div>
  );
}
