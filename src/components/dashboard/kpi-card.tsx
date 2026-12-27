import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { Sparkline } from "@/components/charts/sparkline";
import { HEALTH } from "@/components/shared/status-badge";
import { formatChange, formatDifference, formatValue } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { KpiCardData } from "@/types/dashboard";
import type { ReportingPeriod } from "@/types/reporting";

function Delta({ card, previousLabel }: { card: KpiCardData; previousLabel: string }) {
  const { difference, changePercent, higherIsBetter, unit } = card;
  if (difference === null) {
    return <p className="text-xs text-muted-foreground">No earlier period to compare</p>;
  }
  // Judge at display precision so "+0.0" never shows as a gain or a loss.
  const visible = unit === "units" ? Math.round(difference) : Math.round(difference * 10) / 10;
  const isBetter = visible > 0 === higherIsBetter;
  const Icon = visible === 0 ? ArrowRight : visible > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <p className="text-xs text-muted-foreground">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium",
          visible !== 0 && (isBetter ? "text-success-ink" : "text-critical-ink"),
        )}
      >
        <Icon className="size-3.5" aria-hidden="true" />
        {formatDifference(visible, unit)}
        {changePercent !== null && ` (${formatChange(changePercent)})`}
        <span className="sr-only">{visible === 0 ? "unchanged" : isBetter ? "improved" : "worsened"}</span>
      </span>
      <span className="mt-0.5 block">vs {previousLabel}</span>
    </p>
  );
}

/** @param period the period the card describes; a running one is compared "to date". */
export function KpiCard({ card, period }: { card: KpiCardData; period: ReportingPeriod }) {
  const { icon: StatusIcon, label: statusLabel, color } = HEALTH[card.status];
  return (
    <article className="flex flex-col rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm text-muted-foreground">{card.label}</h2>
        {card.status !== "no_data" && (
          <StatusIcon
            className="mt-0.5 size-4 shrink-0"
            style={{ color }}
            aria-label={statusLabel}
            role="img"
          />
        )}
      </div>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{formatValue(card.value, card.unit)}</p>
      <p className="text-xs text-muted-foreground">
        {card.target === null
          ? " "
          : `Target ${card.key === "totalProduction" && period.isPartial ? "to date " : ""}${formatValue(card.target, card.unit)}`}
      </p>
      <div className="my-2">
        <Sparkline values={card.sparkline} />
      </div>
      <div className="mt-auto">
        <Delta card={card} previousLabel={period.previousLabel} />
      </div>
    </article>
  );
}

export function KpiGrid({ cards, period }: { cards: KpiCardData[]; period: ReportingPeriod }) {
  return (
    <section
      aria-label="Key performance indicators"
      className="grid grid-cols-1 gap-3 min-[22rem]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6"
    >
      {cards.map((card) => (
        <KpiCard key={card.key} card={card} period={period} />
      ))}
    </section>
  );
}
