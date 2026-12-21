import { describe, expect, it } from "vitest";
import { getCurrentNavTitle, isNavItemActive, sidebarNavItems, tagHref, workspaceHref } from "./dashboard-navigation";

describe("dashboard navigation", () => {
  it("matches the dashboard home exactly so it is not active on every /app route", () => {
    expect(isNavItemActive("/app", "/app")).toBe(true);
    expect(isNavItemActive("/app/tags", "/app")).toBe(false);
  });

  it("matches nested routes but not look-alike prefixes", () => {
    expect(isNavItemActive("/app/captures/123", "/app/captures")).toBe(true);
    expect(isNavItemActive("/app/captures-old", "/app/captures")).toBe(false);
  });

  it("derives the header title from the path", () => {
    expect(getCurrentNavTitle("/app/recent")).toBe("Recently Viewed");
    expect(getCurrentNavTitle("/app/unknown")).toBe("Dashboard");
    expect(getCurrentNavTitle("/app/extension-connected")).toBe("Extension connected");
  });

  it("only lists supported routes in the sidebar and encodes URL state", () => {
    expect(sidebarNavItems.map((item) => item.href)).toEqual(["/app", "/app/captures", "/app/favorites"]);
    expect(workspaceHref("a b")).toBe("/app/captures?workspace=a%20b");
    expect(tagHref("t1")).toBe("/app/captures?tag=t1");
  });
});
