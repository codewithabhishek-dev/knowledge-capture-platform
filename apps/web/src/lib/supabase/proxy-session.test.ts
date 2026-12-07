// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getClaims: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: { getClaims: mocks.getClaims },
  })),
}));

import { NextRequest } from "next/server";
import { updateSupabaseProxySession } from "./proxy-session";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-anon-key");
  mocks.getClaims.mockReset();
});

describe("Supabase proxy session", () => {
  it("recognizes verified claims as an authenticated session", async () => {
    mocks.getClaims.mockResolvedValue({
      data: { claims: { sub: "user-id" } },
      error: null,
    });

    const result = await updateSupabaseProxySession(
      new NextRequest("http://localhost:3000/app"),
    );

    expect(result.authenticated).toBe(true);
  });

  it("treats an expired or invalid session as unauthenticated", async () => {
    mocks.getClaims.mockResolvedValue({
      data: { claims: null },
      error: { status: 401 },
    });

    const result = await updateSupabaseProxySession(
      new NextRequest("http://localhost:3000/app"),
    );

    expect(result.authenticated).toBe(false);
  });

  it("surfaces authentication service failures instead of treating them as anonymous", async () => {
    mocks.getClaims.mockResolvedValue({
      data: { claims: null },
      error: { status: 503 },
    });

    await expect(
      updateSupabaseProxySession(new NextRequest("http://localhost:3000/app")),
    ).rejects.toMatchObject({ status: 503 });
  });
});
