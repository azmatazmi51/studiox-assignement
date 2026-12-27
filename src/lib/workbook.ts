/** Spreadsheet building blocks: typed columns, number formats and one consistent look. */
import type { Workbook, Worksheet } from "exceljs";
import { dayToDb } from "@/lib/date-filters";
import type { HealthStatus } from "@/types/metrics";
import type { Day } from "@/types/reporting";

export type CellValue = string | number | Date | null;

/** Excel number formats. Percentages are stored as fractions, so 95% is the number 0.95. */
export const FORMAT = {
  integer: "#,##0",
  decimal: "#,##0.0",
  days: '#,##0.0" days"',
  percent: "0.0%",
  precisePercent: "0.00%",
  currency: '"₹"#,##0',
  date: "d mmm yyyy",
  points: '+0.0" pp";-0.0" pp";0.0" pp"',
  signedInteger: "+#,##0;-#,##0;0",
  signedDecimal: "+0.0;-0.0;0.0",
  signedPercent: "+0.0%;-0.0%;0.0%",
} as const;

export interface SheetColumn<T> {
  header: string;
  width: number;
  value: (row: T) => CellValue;
  /** Excel number format; a function when the unit differs per row. */
  format?: string | ((row: T) => string);
  /** Tints the cell by health status. */
  status?: (row: T) => HealthStatus;
}

/** Styled cells must name the font, or spreadsheet apps fall back to their own. */
export const FONT = { name: "Calibri", size: 11 } as const;

const HEADER_HEIGHT = 32; // room for two lines
const NAVY = "FF0F1D35";
const STATUS_COLORS: Record<HealthStatus, { fill: string; ink: string } | null> = {
  healthy: { fill: "FFE7F6EC", ink: "FF0B6B2B" },
  warning: { fill: "FFFDF3DC", ink: "FF855200" },
  critical: { fill: "FFFCEBEA", ink: "FFAB2222" },
  no_data: null,
};

export const percentCell = (value: number | null) => (value === null ? null : value / 100);
export const dateCell = (day: Day): Date => dayToDb(day);

/** Numbers align right; text is indented so it stays clear of a number beside it. */
const alignment = ({ format }: { format?: unknown }) =>
  format ? ({ horizontal: "right" } as const) : ({ horizontal: "left", indent: 1 } as const);

/** Writes a header row and data rows starting at `startRow`; returns the next free row. */
export function writeTable<T>(
  sheet: Worksheet,
  columns: SheetColumn<T>[],
  rows: readonly T[],
  startRow = 1,
): number {
  const header = sheet.getRow(startRow);
  header.height = HEADER_HEIGHT;
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.header;
    cell.font = { ...FONT, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.alignment = { ...alignment(column), vertical: "middle", wrapText: true };
    const sheetColumn = sheet.getColumn(index + 1);
    sheetColumn.width = Math.max(sheetColumn.width ?? 0, column.width);
  });

  rows.forEach((item, offset) => {
    const row = sheet.getRow(startRow + 1 + offset);
    columns.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      cell.value = column.value(item);
      cell.alignment = alignment(column);
      if (column.format) {
        cell.numFmt = typeof column.format === "function" ? column.format(item) : column.format;
      }
      const colors = column.status && STATUS_COLORS[column.status(item)];
      if (colors) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.fill } };
        cell.font = { ...FONT, color: { argb: colors.ink } };
      }
    });
  });
  return startRow + rows.length + 1;
}

/** A sheet holding one table, with a frozen header and filter buttons. */
export function addTableSheet<T>(
  workbook: Workbook,
  name: string,
  columns: SheetColumn<T>[],
  rows: readonly T[],
  { frozenColumns = 1 }: { frozenColumns?: number } = {},
): void {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", xSplit: frozenColumns, ySplit: 1 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  writeTable(sheet, columns, rows);
  if (rows.length > 0) {
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } };
  } else {
    sheet.getCell(2, 1).value = "No data for this selection";
  }
}
