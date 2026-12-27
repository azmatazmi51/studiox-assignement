"use client";

import { useApp } from "@/components/layout/app-context";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { FilterSelect } from "./filter-select";

/** Factory and product filters, kept in the URL next to the reporting period. */
export function DimensionFilters({ withProduct = false }: { withProduct?: boolean }) {
  const { factories, products } = useApp();
  const { searchParams, setFilter } = useReportingPeriod();
  return (
    <>
      <FilterSelect
        label="Factory"
        allLabel="All factories"
        options={factories}
        value={searchParams.get("factoryId")}
        onChange={(value) => setFilter("factoryId", value)}
      />
      {withProduct && (
        <FilterSelect
          label="Product"
          allLabel="All products"
          options={products}
          value={searchParams.get("productId")}
          onChange={(value) => setFilter("productId", value)}
        />
      )}
    </>
  );
}
