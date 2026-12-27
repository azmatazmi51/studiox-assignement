"use client";

import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import {
  MAX_CUSTOM_RANGE_DAYS,
  countDays,
  financialQuarterOf,
  financialQuarterRange,
  formatDay,
  formatFinancialYear,
  isValidDay,
  shiftPeriod,
} from "@/lib/date-filters";
import { cn } from "@/lib/utils";
import type { PeriodQuery, PeriodType } from "@/types/reporting";
import { useApp } from "./app-context";

const TYPES: { value: PeriodType; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom" },
];

const asDate = (day: string) => new Date(`${day}T00:00:00`);
const pad = (value: number) => String(value).padStart(2, "0");
const asDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Global reporting-period control. The selection lives in the URL. */
export function DateFilter() {
  const { period, setPeriod } = useReportingPeriod();
  const { dataThrough, coverage } = useApp();
  const [open, setOpen] = useState(false);
  // Choosing "Custom" opens the picker first; nothing is applied until dates are confirmed.
  const [mode, setMode] = useState<PeriodType>(period.type);

  const firstDay = coverage?.start ?? dataThrough;
  const apply = (query: PeriodQuery) => {
    setPeriod(query);
    setOpen(false);
  };
  const changeOpen = (next: boolean) => {
    if (next) setMode(period.type);
    setOpen(next);
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2 xl:w-auto">
      <div role="group" aria-label="Reporting period" className="flex rounded-lg bg-muted p-0.5">
        {TYPES.map(({ value, label }) => {
          const isActive = open ? mode === value : period.type === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                if (value === "custom") {
                  setMode("custom");
                  setOpen(true);
                } else {
                  apply({ period: value });
                }
              }}
              className={cn(
                "h-7 rounded-md px-2.5 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:px-3",
                isActive && "bg-card font-medium text-foreground shadow-sm",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous period"
          disabled={period.start <= firstDay}
          onClick={() => setPeriod(shiftPeriod(period, -1))}
        >
          <ChevronLeft />
        </Button>
        <Popover open={open} onOpenChange={changeOpen}>
          <PopoverTrigger
            render={<Button variant="outline" className="min-w-40 justify-start font-normal" />}
          >
            <CalendarDays className="text-muted-foreground" />
            {period.label}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto p-3">
            {mode === "weekly" && (
              <Calendar
                mode="single"
                weekStartsOn={1}
                defaultMonth={asDate(period.start)}
                selected={asDate(period.start)}
                modifiers={{ week: { from: asDate(period.start), to: asDate(period.end) } }}
                modifiersClassNames={{ week: "bg-accent" }}
                disabled={{ before: asDate(firstDay), after: asDate(dataThrough) }}
                onSelect={(date) => date && apply({ period: "weekly", startDate: asDay(date) })}
              />
            )}
            {mode === "monthly" && (
              <MonthPicker
                selected={period.start}
                firstDay={firstDay}
                lastDay={dataThrough}
                onSelect={(startDate) => apply({ period: "monthly", startDate })}
              />
            )}
            {mode === "quarterly" && (
              <QuarterPicker
                selected={period.start}
                firstDay={firstDay}
                lastDay={dataThrough}
                onSelect={(startDate) => apply({ period: "quarterly", startDate })}
              />
            )}
            {mode === "yearly" && (
              <YearPicker
                selected={period.start}
                firstDay={firstDay}
                lastDay={dataThrough}
                onSelect={(startDate) => apply({ period: "yearly", startDate })}
              />
            )}
            {mode === "custom" && (
              <CustomRangeForm
                initial={{ start: period.start, end: period.effectiveEnd }}
                min={firstDay}
                max={dataThrough}
                onApply={(startDate, endDate) => apply({ period: "custom", startDate, endDate })}
              />
            )}
          </PopoverContent>
        </Popover>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next period"
          disabled={period.end >= dataThrough}
          onClick={() => setPeriod(shiftPeriod(period, 1))}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

interface PickerProps {
  selected: string;
  firstDay: string;
  lastDay: string;
  onSelect: (day: string) => void;
}

/** Year heading with previous and next buttons, limited to years that have data. */
function YearStepper({
  year,
  min,
  max,
  label = String(year),
  onChange,
}: {
  year: number;
  min: number;
  max: number;
  label?: string;
  onChange: (year: number) => void;
}) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Previous year"
        disabled={year <= min}
        onClick={() => onChange(year - 1)}
      >
        <ChevronLeft />
      </Button>
      <span className="text-sm font-medium">{label}</span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next year"
        disabled={year >= max}
        onClick={() => onChange(year + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

function MonthPicker({ selected, firstDay, lastDay, onSelect }: PickerProps) {
  const [year, setYear] = useState(Number(selected.slice(0, 4)));
  return (
    <div className="w-64">
      <YearStepper
        year={year}
        min={Number(firstDay.slice(0, 4))}
        max={Number(lastDay.slice(0, 4))}
        onChange={setYear}
      />
      <div className="grid grid-cols-3 gap-1">
        {Array.from({ length: 12 }, (_, index) => {
          const month = `${year}-${pad(index + 1)}`;
          const isSelected = selected.startsWith(month);
          return (
            <Button
              key={month}
              variant={isSelected ? "default" : "ghost"}
              aria-pressed={isSelected}
              disabled={month < firstDay.slice(0, 7) || month > lastDay.slice(0, 7)}
              onClick={() => onSelect(`${month}-01`)}
            >
              {formatDay(`${month}-01`, "MMM")}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function QuarterPicker({ selected, firstDay, lastDay, onSelect }: PickerProps) {
  const [financialYear, setFinancialYear] = useState(financialQuarterOf(selected).financialYear);
  return (
    <div className="w-64">
      <YearStepper
        year={financialYear}
        min={financialQuarterOf(firstDay).financialYear}
        max={financialQuarterOf(lastDay).financialYear}
        label={formatFinancialYear(financialYear)}
        onChange={setFinancialYear}
      />
      <div className="grid grid-cols-2 gap-1">
        {[1, 2, 3, 4].map((quarter) => {
          const { start, end } = financialQuarterRange({ financialYear, quarter });
          const isSelected = selected === start;
          return (
            <Button
              key={quarter}
              variant={isSelected ? "default" : "ghost"}
              aria-pressed={isSelected}
              disabled={end < firstDay || start > lastDay}
              onClick={() => onSelect(start)}
              className="h-12 flex-col gap-0"
            >
              Q{quarter}
              <span className="text-xs font-normal opacity-75">
                {formatDay(start, "MMM")}–{formatDay(end, "MMM yyyy")}
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function YearPicker({ selected, firstDay, lastDay, onSelect }: PickerProps) {
  const first = Number(firstDay.slice(0, 4));
  const last = Number(lastDay.slice(0, 4));
  return (
    <div className="grid w-48 gap-1">
      {Array.from({ length: last - first + 1 }, (_, index) => {
        const year = String(last - index);
        const isSelected = selected.startsWith(year);
        return (
          <Button
            key={year}
            variant={isSelected ? "default" : "ghost"}
            aria-pressed={isSelected}
            onClick={() => onSelect(`${year}-01-01`)}
          >
            {year}
          </Button>
        );
      })}
    </div>
  );
}

function rangeError(start: string, end: string): string | null {
  if (!isValidDay(start) || !isValidDay(end)) return "Choose both a start and an end date.";
  if (start > end) return "The end date must be on or after the start date.";
  if (countDays({ start, end }) > MAX_CUSTOM_RANGE_DAYS) {
    return `A range can cover at most ${MAX_CUSTOM_RANGE_DAYS} days.`;
  }
  return null;
}

function CustomRangeForm({
  initial,
  min,
  max,
  onApply,
}: {
  initial: { start: string; end: string };
  min: string;
  max: string;
  onApply: (start: string, end: string) => void;
}) {
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const error = rangeError(start, end);

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!error) onApply(start, end);
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-1">
          <Label htmlFor="range-start">Start date</Label>
          <Input
            id="range-start"
            type="date"
            value={start}
            min={min}
            max={max}
            onChange={(e) => setStart(e.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="range-end">End date</Label>
          <Input
            id="range-end"
            type="date"
            value={end}
            min={min}
            max={max}
            aria-invalid={error !== null}
            aria-describedby="range-error"
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
      </div>
      <Calendar
        mode="range"
        weekStartsOn={1}
        className="mx-auto"
        defaultMonth={asDate(initial.end)}
        selected={{
          from: isValidDay(start) ? asDate(start) : undefined,
          to: isValidDay(end) ? asDate(end) : undefined,
        }}
        disabled={{ before: asDate(min), after: asDate(max) }}
        onSelect={(range) => {
          if (range?.from) setStart(asDay(range.from));
          if (range?.to) setEnd(asDay(range.to));
        }}
      />
      <p id="range-error" role="status" className="min-h-4 text-xs text-critical-ink">
        {error}
      </p>
      <Button type="submit" disabled={error !== null}>
        Apply range
      </Button>
    </form>
  );
}
