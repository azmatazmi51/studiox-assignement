"use client";

import { useState } from "react";
import { ENTRY_CONFIG } from "@/components/entries/entry-config";
import { RecordsTable } from "@/components/tables/records-table";
import { Button } from "@/components/ui/button";
import { DOMAINS, type Domain } from "@/types/operations";

/** Source records of the period, one kind at a time. */
export function ReportRecords({ factoryId }: { factoryId: string }) {
  const [domain, setDomain] = useState<Domain>("production");
  return (
    <div>
      <div role="group" aria-label="Kind of record" className="mb-2 flex flex-wrap gap-1">
        {DOMAINS.map((item) => (
          <Button
            key={item}
            variant={item === domain ? "secondary" : "ghost"}
            aria-pressed={item === domain}
            onClick={() => setDomain(item)}
          >
            {ENTRY_CONFIG[item].title}
          </Button>
        ))}
      </div>
      <RecordsTable
        key={domain}
        domain={domain}
        title={`${ENTRY_CONFIG[domain].title} records`}
        dateLabel={domain === "deliveries" ? "Delivered" : "Date"}
        factoryId={factoryId}
      />
    </div>
  );
}
