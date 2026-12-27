import { PortalFrame } from "@/components/layout/portal-frame";

/** Live data: never prerendered at build time. */
export const dynamic = "force-dynamic";

export default function FactoryLayout({ children }: LayoutProps<"/factory">) {
  return <PortalFrame portal="factory">{children}</PortalFrame>;
}
