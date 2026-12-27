import {
  Bell,
  Boxes,
  ChartColumn,
  CircleCheckBig,
  ClipboardList,
  Factory,
  FileChartColumn,
  Gauge,
  History,
  LayoutDashboard,
  Settings,
  Target,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Portal } from "@/lib/permissions";

interface NavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAVIGATION: Record<Portal, NavigationItem[]> = {
  management: [
    { href: "/management/overview", label: "Executive Overview", icon: LayoutDashboard },
    { href: "/management/factories", label: "Factory Performance", icon: Factory },
    { href: "/management/analytics/production", label: "Production Analytics", icon: ChartColumn },
    { href: "/management/analytics/equipment", label: "Equipment & OEE", icon: Gauge },
    { href: "/management/analytics/delivery", label: "Delivery Performance", icon: Truck },
    { href: "/management/analytics/quality", label: "Quality Management", icon: CircleCheckBig },
    { href: "/management/analytics/inventory", label: "Inventory Management", icon: Boxes },
    { href: "/management/alerts", label: "Alerts & Notifications", icon: Bell },
    { href: "/management/targets", label: "Production Targets", icon: Target },
    { href: "/management/users", label: "Users & Access", icon: Users },
    { href: "/management/audit", label: "Audit Log", icon: History },
    { href: "/management/settings", label: "Settings", icon: Settings },
  ],
  factory: [
    { href: "/factory/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/factory/production", label: "Production", icon: ClipboardList },
    { href: "/factory/equipment", label: "Equipment", icon: Gauge },
    { href: "/factory/deliveries", label: "Deliveries", icon: Truck },
    { href: "/factory/quality", label: "Quality", icon: CircleCheckBig },
    { href: "/factory/inventory", label: "Inventory", icon: Boxes },
    { href: "/factory/reports", label: "Reports", icon: FileChartColumn },
  ],
};
