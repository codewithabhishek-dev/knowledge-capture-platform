// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateSupabaseProxySession: vi.fn(),
}));

vi.mock("@/lib/supabase/proxy-session", () => ({
  updateSupabaseProxySession: mocks.updateSupabaseProxySession,
}));

import { NextRequest, NextResponse } from "next/server";
import { updateSupabaseProxySession } from "@/lib/supabase/proxy-session";
import { proxy } from "./proxy";

beforeEach(() => {
  vi.mocked(updateSupabaseProxySession).mockReset();
  vi.mocked(updateSupabaseProxySession).mockResolvedValue({
    response: NextResponse.next(),
    authenticated: false,
  });
});

describe("authentication proxy", () => {
  it("redirects unauthenticated protected requests to login and preserves their path", async () => {
    const response = await proxy(
      new NextRequest("http://localhost:3000/app/workspace?tab=recent"),
    );
    const destination = new URL(response.headers.get("location") ?? "");

    expect(destination.pathname).toBe("/auth/login");
    expect(destination.searchParams.get("next")).toBe("/app/workspace?tab=recent");
  });

  it("redirects authenticated landing requests to the dashboard", async () => {
    vi.mocked(updateSupabaseProxySession).mockResolvedValue({
      response: NextResponse.next(),
      authenticated: true,
    });

    const response = await proxy(new NextRequest("http://localhost:3000/"));

    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/app");
  });

  it("preserves refreshed Supabase cookies when redirecting", async () => {
    const sessionResponse = NextResponse.next();
    sessionResponse.headers.set("cache-control", "private, no-store, max-age=0");
    sessionResponse.cookies.set("sb-project-auth-token", "refreshed-session", {
      httpOnly: true,
      path: "/",
    });
    vi.mocked(updateSupabaseProxySession).mockResolvedValue({
      response: sessionResponse,
      authenticated: true,
    });

    const response = await proxy(new NextRequest("http://localhost:3000/"));

    expect(response.cookies.get("sb-project-auth-token")?.value).toBe("refreshed-session");
    expect(response.cookies.get("sb-project-auth-token")?.httpOnly).toBe(true);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("lets the page load when Supabase cannot verify a session in time", async () => {
    vi.mocked(updateSupabaseProxySession).mockRejectedValue(new Error("network failure"));

    const response = await proxy(new NextRequest("http://localhost:3000/app"));

    // Not a 503 and not a redirect: the client-side check and the backend still protect data.
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
});
