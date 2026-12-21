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

// Only routes backed by real functionality appear in the sidebar. Recent and Archived are not
// offered until the backend supports them; their placeholder routes stay out of the nav.
export const sidebarNavItems: DashboardNavItem[] = dashboardNavItems.filter((item) =>
  [DASHBOARD_HOME, "/app/captures", "/app/favorites"].includes(item.href),
);

/** Link to the captures list scoped by a workspace (URL state, so it is shareable). */
export function workspaceHref(workspaceId: string): string {
  return `/app/captures?workspace=${encodeURIComponent(workspaceId)}`;
}

export function tagHref(tagId: string): string {
  return `/app/captures?tag=${encodeURIComponent(tagId)}`;
}

// The dashboard home is "/app", which prefixes every other route, so it must match exactly.
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === DASHBOARD_HOME) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Pages that are not in the navigation but still need a breadcrumb title.
const EXTRA_PAGE_TITLES: Record<string, string> = { "/app/extension-connected": "Extension connected" };

export function getCurrentNavTitle(pathname: string): string {
  return EXTRA_PAGE_TITLES[pathname] ?? dashboardNavItems.find((item) => isNavItemActive(pathname, item.href))?.title ?? "Dashboard";
}
