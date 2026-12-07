import {
  Clock,
  FolderKanban,
  LayoutDashboard,
  Library,
  Settings,
  Star,
  Tags,
  type LucideIcon,
} from "lucide-react";

export interface DashboardNavItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

export const DASHBOARD_HOME = "/app";
export const DASHBOARD_SETTINGS = "/app/settings";

export const dashboardNavItems: DashboardNavItem[] = [
  { title: "Dashboard", href: DASHBOARD_HOME, icon: LayoutDashboard },
  { title: "All Captures", href: "/app/captures", icon: Library },
  { title: "Workspaces", href: "/app/workspaces", icon: FolderKanban },
  { title: "Tags", href: "/app/tags", icon: Tags },
  { title: "Favorites", href: "/app/favorites", icon: Star },
  { title: "Recently Viewed", href: "/app/recent", icon: Clock },
  { title: "Settings", href: DASHBOARD_SETTINGS, icon: Settings },
];

// The dashboard home is "/app", which prefixes every other route, so it must match exactly.
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === DASHBOARD_HOME) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getCurrentNavTitle(pathname: string): string {
  return dashboardNavItems.find((item) => isNavItemActive(pathname, item.href))?.title ?? "Dashboard";
}
