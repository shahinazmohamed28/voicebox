/** Skeleton placeholders: they keep the page layout still while data loads. */

export function SkeletonStatCards({ count = 4 }) {
  return (
    <div className="grid cols-4" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div className="card stat-card" key={i}>
          <div className="skel skel-line" style={{ width: '45%' }} />
          <div className="skel skel-stat" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonCharts({ count = 2, height = 240 }) {
  return (
    <div className="grid cols-2" style={{ marginTop: 18 }} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div className="card" key={i}>
          <div className="skel skel-line" style={{ width: '35%' }} />
          <div className="skel skel-chart" style={{ height }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonRows({ count = 4 }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div className="skel-row" key={i}>
          <div className="skel skel-line" style={{ width: `${70 - i * 8}%` }} />
          <div className="skel skel-line" style={{ width: '30%' }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonPage() {
  return (
    <div>
      <SkeletonStatCards />
      <SkeletonCharts />
    </div>
  );
}
