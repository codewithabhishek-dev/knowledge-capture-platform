import { describe, expect, it } from "vitest";
import { getCurrentNavTitle, isNavItemActive } from "./dashboard-navigation";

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
  });
});
