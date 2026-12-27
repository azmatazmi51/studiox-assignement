"use client";

import { DataTable, type Column } from "@/components/tables/data-table";
import { formatCurrency, formatInteger, formatPercent, formatValue } from "@/lib/format";
import type { ProductPerformance } from "@/types/dashboard";
import type { Kpis } from "@/types/metrics";

const figure = (
  id: keyof Kpis,
  header: string,
  format: (value: number | null) => string,
): Column<ProductPerformance> => ({
  id,
  header,
  align: "right",
  sortValue: ({ kpis }) => kpis[id],
  cell: ({ kpis }) => format(kpis[id]),
});

const BASE: Column<ProductPerformance>[] = [
  {
    id: "name",
    header: "Product",
    sortValue: (product) => product.name,
    cell: (product) => <span className="font-medium">{product.name}</span>,
  },
  { id: "sku", header: "SKU", sortValue: (product) => product.sku, cell: (product) => product.sku },
  {
    id: "category",
    header: "Category",
    sortValue: (product) => product.category,
    cell: (product) => product.category,
  },
];

const VIEWS = {
  quality: {
    title: "Quality by product",
    sort: { id: "firstPassYield", direction: "asc" },
    columns: [
      ...BASE,
      figure("inspectedUnits", "Inspected", formatInteger),
      figure("defectiveUnits", "Defective", formatInteger),
      figure("reworkedUnits", "Reworked", formatInteger),
      figure("firstPassYield", "First-pass yield", formatPercent),
    ],
  },
  inventory: {
    title: "Inventory by product",
    sort: { id: "inventoryDays", direction: "desc" },
    columns: [
      ...BASE,
      figure("averageInventoryValue", "Average value", formatCurrency),
      figure("costOfGoodsSold", "Cost of goods sold", formatCurrency),
      figure("inventoryDays", "Inventory days", (value) => formatValue(value, "days")),
    ],
  },
} as const satisfies Record<string, unknown>;

export function ProductTable({
  products,
  view,
}: {
  products: ProductPerformance[];
  view: keyof typeof VIEWS;
}) {
  const { title, sort, columns } = VIEWS[view];
  return (
    <DataTable
      title={title}
      columns={[...columns]}
      rows={products}
      rowKey={(product) => product.id}
      searchText={(product) => `${product.name} ${product.sku} ${product.category}`}
      searchPlaceholder="Search products"
      initialSort={sort}
    />
  );
}
