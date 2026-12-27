"use client";

import { useMutation } from "@tanstack/react-query";
import { Download, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useReportingPeriod } from "@/hooks/use-reporting-period";
import { downloadFile } from "@/lib/api-client";
import type { ExportReport } from "@/types/export";

/** Downloads the current view, with its period and filters, as an Excel workbook. */
export function ExportButton({
  report,
  factoryId,
  productId,
}: {
  report: ExportReport;
  factoryId?: string;
  productId?: string;
}) {
  const { query, period } = useReportingPeriod();
  const download = useMutation({
    mutationFn: () => downloadFile("export", { ...query, report, factoryId, productId }),
    onSuccess: (fileName) => toast.success(`Downloaded ${fileName}`),
    onError: (error) => toast.error(error.message),
  });
  return (
    <Button
      variant="outline"
      disabled={download.isPending || period.elapsedDays === 0}
      onClick={() => download.mutate()}
    >
      {download.isPending ? (
        <LoaderCircle className="animate-spin motion-reduce:animate-none" />
      ) : (
        <Download />
      )}
      {download.isPending ? "Exporting…" : "Export to Excel"}
    </Button>
  );
}
