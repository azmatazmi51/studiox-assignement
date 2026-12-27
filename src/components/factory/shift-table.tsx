import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatInteger, formatPercent } from "@/lib/format";
import { SHIFT_LABELS } from "@/lib/planning";
import type { ShiftSummary } from "@/types/factory-portal";

export function ShiftTable({ shifts }: { shifts: ShiftSummary[] }) {
  if (shifts.length === 0) return null;
  return (
    <section aria-label="Production by shift" className="rounded-lg border bg-card">
      <h2 className="p-4 text-base font-medium">Production by shift</h2>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/60 hover:bg-muted/60">
            <TableHead className="pl-4">Shift</TableHead>
            <TableHead className="text-right">Records</TableHead>
            <TableHead className="text-right">Planned</TableHead>
            <TableHead className="text-right">Actual</TableHead>
            <TableHead className="text-right">Defective</TableHead>
            <TableHead className="pr-4 text-right">Achievement</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shifts.map((row) => (
            <TableRow key={row.shift} className="tabular-nums">
              <TableCell className="pl-4">{SHIFT_LABELS[row.shift]}</TableCell>
              <TableCell className="text-right">{formatInteger(row.records)}</TableCell>
              <TableCell className="text-right">{formatInteger(row.planned)}</TableCell>
              <TableCell className="text-right">{formatInteger(row.actual)}</TableCell>
              <TableCell className="text-right">{formatInteger(row.defective)}</TableCell>
              <TableCell className="pr-4 text-right">{formatPercent(row.achievement)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
