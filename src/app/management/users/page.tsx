import type { Metadata } from "next";
import { UsersView } from "@/components/admin/users-view";
import { requirePortal } from "@/lib/page-auth";
import { listFactories } from "@/services/factory.service";

export const metadata: Metadata = { title: "Users & Access" };

export default async function UsersPage() {
  await requirePortal("management");
  const factories = await listFactories();
  return <UsersView factories={factories.map(({ id, code, name }) => ({ id, code, name }))} />;
}
