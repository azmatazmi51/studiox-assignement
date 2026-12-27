import { PortalFrame } from "@/components/layout/portal-frame";

/** Live data: never prerendered at build time. */
export const dynamic = "force-dynamic";

export default function ManagementLayout({ children }: LayoutProps<"/management">) {
  return <PortalFrame portal="management">{children}</PortalFrame>;
}
