// @vitest-environment node

// The proxy parses the cookie the browser client writes. This test lets the real browser client
// write it (name, base64url encoding, chunking) and feeds it to the proxy, so a change in the
// library's cookie format fails here instead of silently signing every user out in production.

import { generateKeyPairSync, sign } from "node:crypto";
import { createBrowserClient } from "@supabase/ssr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { updateSupabaseProxySession } from "./proxy-session";

const URL_ = "https://abcdefghijklmnop.supabase.co";
const KID = "browser-cookie-key";
const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url");
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });

function accessToken(exp: number): string {
  const header = b64(JSON.stringify({ alg: "ES256", typ: "JWT", kid: KID }));
  const payload = b64(JSON.stringify({ sub: "user-1", aud: "authenticated", exp }));
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${payload}.${b64(signature)}`;
}

// What Supabase answers when the browser client validates a session it is given.
const userResponse = (metadataSize: number) =>
  JSON.stringify({
    id: "user-1",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: { padding: "x".repeat(metadataSize) },
    created_at: "2026-01-01T00:00:00Z",
  });

function stubSupabase(metadataSize: number) {
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "ES256", use: "sig", key_ops: ["verify"] };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      new Response(String(url).endsWith("/.well-known/jwks.json") ? JSON.stringify({ keys: [jwk] }) : userResponse(metadataSize), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    ),
  );
}

/** Signs a user in with the real browser client and returns the cookies it wrote. */
async function cookiesWrittenByBrowserClient(token: string): Promise<Map<string, string>> {
  const jar = new Map<string, string>();
  const client = createBrowserClient(URL_, "public-anon-key", {
    isSingleton: false,
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies: { name: string; value: string; options?: { maxAge?: number } }[]) =>
        cookies.forEach(({ name, value, options }) => {
          if (!value || options?.maxAge === 0) jar.delete(name);
          else jar.set(name, value);
        }),
    },
  });
  const { error } = await client.auth.setSession({ access_token: token, refresh_token: "refresh-1" });
  expect(error).toBeNull();
  return jar;
}

const requestWith = (jar: Map<string, string>) =>
  new NextRequest("http://localhost:3000/app", {
    headers: { cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; ") },
  });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-anon-key");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("proxy reads the cookie the real browser client writes", () => {
  it.each([
    ["a small session in one cookie", 10, 1],
    ["a large session split across chunked cookies", 9_000, 2],
  ])("%s", async (_name, metadataSize, minimumCookies) => {
    stubSupabase(metadataSize);
    const jar = await cookiesWrittenByBrowserClient(accessToken(Math.floor(Date.now() / 1000) + 3600));

    expect(jar.size).toBeGreaterThanOrEqual(minimumCookies);
    expect([...jar.keys()].every((name) => name.startsWith("sb-abcdefghijklmnop-auth-token"))).toBe(true);
    expect((await updateSupabaseProxySession(requestWith(jar))).status).toBe("valid");
  });

  it("recognises the same cookie as expired once the access token has run out", async () => {
    stubSupabase(10);
    const jar = await cookiesWrittenByBrowserClient(accessToken(Math.floor(Date.now() / 1000) + 3600));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 2 * 3600 * 1000);

    expect((await updateSupabaseProxySession(requestWith(jar))).status).toBe("expired");
  });
});
