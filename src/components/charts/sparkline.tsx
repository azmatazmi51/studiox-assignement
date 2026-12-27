/** Decorative mini trend for KPI cards; the same data is available in the charts below. */
export function Sparkline({ values }: { values: (number | null)[] }) {
  const points = values.flatMap((value, index) => (value === null ? [] : [{ value, index }]));
  if (points.length < 2) return <div className="h-8" aria-hidden="true" />;
  const min = Math.min(...points.map((point) => point.value));
  const span = Math.max(...points.map((point) => point.value)) - min || 1;
  const x = (index: number) => 2 + (index / (values.length - 1)) * 96;
  const y = (value: number) => 28 - ((value - min) / span) * 24;
  const path = points
    .map(({ value, index }, i) => `${i === 0 ? "M" : "L"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-8 w-full" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
