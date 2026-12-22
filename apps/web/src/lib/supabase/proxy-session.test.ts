// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getClaims: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

import { NextRequest } from "next/server";
import { updateSupabaseProxySession } from "./proxy-session";

const COOKIE = "sb-example-auth-token"; // project ref "example" from the stubbed URL
const NOW = 1_800_000_000_000;
const inSeconds = (seconds: number) => Math.floor((NOW + seconds * 1000) / 1000);

const base64url = (value: string) => Buffer.from(value).toString("base64url");
const sessionJson = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({ access_token: "header.payload.signature", refresh_token: "refresh-1", ...overrides });

function requestWith(cookies: Record<string, string>) {
  const header = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  return new NextRequest("http://localhost:3000/app", { headers: header ? { cookie: header } : {} });
}
const withSession = (json = sessionJson()) => requestWith({ [COOKIE]: `base64-${base64url(json)}` });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-anon-key");
  mocks.getClaims.mockReset();
  mocks.createClient.mockReset();
  mocks.createClient.mockReturnValue({ auth: { getClaims: mocks.getClaims } });
});

describe("Supabase proxy session", () => {
  it("is valid for a verified, unexpired access token", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "u", exp: inSeconds(600) } }, error: null });
    const result = await updateSupabaseProxySession(withSession());
    expect(result.status).toBe("valid");
    expect(mocks.getClaims).toHaveBeenCalledWith("header.payload.signature", { allowExpired: true });
  });

  it("is expired, not signed out, for a verified expired token with a refresh token", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "u", exp: inSeconds(-5) } }, error: null });
    expect((await updateSupabaseProxySession(withSession())).status).toBe("expired");
  });

  it("is none for a signed token that has no expiry claim", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "u" } }, error: null });
    expect((await updateSupabaseProxySession(withSession())).status).toBe("none");
  });

  it("is none for an expired token without a refresh token", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "u", exp: inSeconds(-5) } }, error: null });
    const request = withSession(sessionJson({ refresh_token: "" }));
    expect((await updateSupabaseProxySession(request)).status).toBe("none");
  });

  it("never refreshes: the client keeps no session, cannot auto-refresh and only verifies the token", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "u", exp: inSeconds(600) } }, error: null });
    await updateSupabaseProxySession(withSession());
    expect(mocks.createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "public-anon-key",
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    );
    // Only a token that is passed in is verified; getClaims() without one would read and refresh the session.
    expect(mocks.getClaims.mock.calls[0][0]).toBeTypeOf("string");
  });

  it("never sets a cookie, even for an expired session", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "u", exp: inSeconds(-5) } }, error: null });
    const result = await updateSupabaseProxySession(withSession());
    expect(result.response.cookies.getAll()).toEqual([]);
    expect(result.response.headers.get("set-cookie")).toBeNull();
    expect(result.response.headers.get("cache-control")).toContain("no-store");
  });

  it.each([
    ["no cookie", requestWith({})],
    ["an unrelated cookie", requestWith({ "sb-other-auth-token": "x" })],
    ["a malformed cookie", requestWith({ [COOKIE]: "base64-!!!not-base64!!!" })],
    ["a cookie that is not JSON", requestWith({ [COOKIE]: base64url("nope").replace(/^/, "base64-") })],
    ["a session without an access token", withSession(JSON.stringify({ refresh_token: "r" }))],
  ])("is none and contacts nothing for %s", async (_name, request) => {
    expect((await updateSupabaseProxySession(request)).status).toBe("none");
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("reads a session split across chunked cookies and an unprefixed JSON cookie", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "u", exp: inSeconds(600) } }, error: null });
    const encoded = `base64-${base64url(sessionJson())}`;
    const half = Math.floor(encoded.length / 2);
    const chunked = requestWith({ [`${COOKIE}.0`]: encoded.slice(0, half), [`${COOKIE}.1`]: encoded.slice(half) });
    expect((await updateSupabaseProxySession(chunked)).status).toBe("valid");

    const plain = requestWith({ [COOKIE]: encodeURIComponent(sessionJson()) });
    expect((await updateSupabaseProxySession(plain)).status).toBe("valid");
  });

  it("treats a forged or rejected token as unauthenticated", async () => {
    mocks.getClaims.mockResolvedValue({ data: null, error: { status: 401 } });
    expect((await updateSupabaseProxySession(withSession())).status).toBe("none");
  });

  it("surfaces authentication service failures instead of treating them as anonymous", async () => {
    mocks.getClaims.mockResolvedValue({ data: null, error: { status: 503 } });
    await expect(updateSupabaseProxySession(withSession())).rejects.toMatchObject({ status: 503 });
  });

  it("requires the public Supabase variables", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    await expect(updateSupabaseProxySession(withSession())).rejects.toThrow(/environment variables/);
  });
});
