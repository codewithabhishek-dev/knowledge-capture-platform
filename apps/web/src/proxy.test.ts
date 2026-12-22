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
    status: "none",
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
      status: "valid",
    });

    const response = await proxy(new NextRequest("http://localhost:3000/"));

    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/app");
  });

  it("lets a protected page load for an expired session so the browser can restore it", async () => {
    vi.mocked(updateSupabaseProxySession).mockResolvedValue({
      response: NextResponse.next(),
      status: "expired",
    });

    for (const path of ["/app", "/app/captures?capture=1", "/auth/extension"]) {
      const response = await proxy(new NextRequest(`http://localhost:3000${path}`));
      expect(response.headers.get("location")).toBeNull();
    }
  });

  it("treats an expired session as signed out on guest pages, so a revoked session cannot loop", async () => {
    vi.mocked(updateSupabaseProxySession).mockResolvedValue({
      response: NextResponse.next(),
      status: "expired",
    });

    for (const path of ["/", "/auth/login", "/auth/register"]) {
      const response = await proxy(new NextRequest(`http://localhost:3000${path}`));
      expect(response.headers.get("location")).toBeNull();
    }
  });

  it("keeps the no-store headers on a redirect and sets no cookies", async () => {
    const sessionResponse = NextResponse.next({ headers: { "cache-control": "private, no-store, max-age=0" } });
    vi.mocked(updateSupabaseProxySession).mockResolvedValue({ response: sessionResponse, status: "valid" });

    const response = await proxy(new NextRequest("http://localhost:3000/"));

    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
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
