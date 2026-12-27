import type { Metadata } from "next";
import { AuditView } from "@/components/admin/audit-view";
import { requirePortal } from "@/lib/page-auth";

export const metadata: Metadata = { title: "Audit Log" };

export default async function AuditPage() {
  await requirePortal("management");
  return <AuditView />;
}
