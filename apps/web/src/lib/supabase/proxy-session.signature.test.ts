// @vitest-environment node

// Runs the real Supabase client against a locally generated ES256 key (no mocks of the library), to
// prove the proxy's signature check: an expired token is recognised only if Supabase signed it.

import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { updateSupabaseProxySession } from "./proxy-session";

const KID = "test-key";
const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url");
const keys = () => generateKeyPairSync("ec", { namedCurve: "P-256" });

function signedToken(privateKey: KeyObject, claims: Record<string, unknown>, kid = KID): string {
  const header = b64(JSON.stringify({ alg: "ES256", typ: "JWT", kid }));
  const payload = b64(JSON.stringify(claims));
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${payload}.${b64(signature)}`;
}

function requestWith(accessToken: string, refreshToken = "refresh-1") {
  const session = JSON.stringify({ access_token: accessToken, refresh_token: refreshToken });
  return new NextRequest("http://localhost:3000/app", {
    headers: { cookie: `sb-example-auth-token=base64-${b64(session)}` },
  });
}

const nowSeconds = () => Math.floor(Date.now() / 1000);
// One trusted key for the whole file: the Supabase client caches the signing keys it fetched for 10
// minutes, so a new key per test would be ignored and the "reject" tests would pass for the wrong reason.
const trusted = keys();

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-anon-key");
  const jwk = { ...trusted.publicKey.export({ format: "jwk" }), kid: KID, alg: "ES256", use: "sig", key_ops: ["verify"] };
  // Like Supabase: the public keys are served, and /user (asked about tokens whose key is not in the
  // key set) refuses a token it did not issue.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      String(url).endsWith("/.well-known/jwks.json")
        ? new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { "content-type": "application/json" } })
        : new Response(JSON.stringify({ code: 403, error_code: "bad_jwt", msg: "invalid JWT" }), { status: 403, headers: { "content-type": "application/json" } }),
    ),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("proxy session signature check (real Supabase client)", () => {
  it("accepts a token Supabase signed", async () => {
    const token = signedToken(trusted.privateKey, { sub: "u1", exp: nowSeconds() + 600 });
    expect((await updateSupabaseProxySession(requestWith(token))).status).toBe("valid");
  });

  it("recognises an expired, genuinely signed token as restorable", async () => {
    const token = signedToken(trusted.privateKey, { sub: "u1", exp: nowSeconds() - 30 });
    expect((await updateSupabaseProxySession(requestWith(token))).status).toBe("expired");
  });

  it("does not treat an expired token with no refresh token as restorable", async () => {
    const token = signedToken(trusted.privateKey, { sub: "u1", exp: nowSeconds() - 30 });
    expect((await updateSupabaseProxySession(requestWith(token, ""))).status).toBe("none");
  });

  it("rejects a token signed with someone else's key, expired or not", async () => {
    const forger = keys();
    for (const exp of [nowSeconds() + 600, nowSeconds() - 30]) {
      const token = signedToken(forger.privateKey, { sub: "attacker", exp });
      expect((await updateSupabaseProxySession(requestWith(token))).status).toBe("none");
    }
  });

  it("rejects a token whose payload was changed after signing", async () => {
    const [header, , signature] = signedToken(trusted.privateKey, { sub: "u1", exp: nowSeconds() - 30 }).split(".");
    const tampered = `${header}.${b64(JSON.stringify({ sub: "admin", exp: nowSeconds() + 9999 }))}.${signature}`;
    expect((await updateSupabaseProxySession(requestWith(tampered))).status).toBe("none");
  });

  it("only ever contacts Supabase for the public signing keys, never to refresh or read a session", async () => {
    await updateSupabaseProxySession(requestWith(signedToken(trusted.privateKey, { sub: "u1", exp: nowSeconds() + 600 })));
    await updateSupabaseProxySession(requestWith(signedToken(trusted.privateKey, { sub: "u1", exp: nowSeconds() - 30 })));
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => String(url));
    expect(urls.every((url) => url.endsWith("/auth/v1/.well-known/jwks.json"))).toBe(true);
  });

  it("rejects a token with an unknown key id (the client then asks Supabase, which refuses it)", async () => {
    const token = signedToken(trusted.privateKey, { sub: "u1", exp: nowSeconds() + 600 }, "some-other-kid");
    expect((await updateSupabaseProxySession(requestWith(token))).status).toBe("none");
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith("/auth/v1/user"))).toBe(true);
  });
});
