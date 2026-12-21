import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PairingError,
  completePairing,
  connectExtensionAccount,
  disconnectExtensionAccount,
  getExtensionSession,
  getValidAccessToken,
  preparePairing,
} from "./auth";

const clientId = "a".repeat(32);
const redirectUri = `https://${clientId}.chromiumapp.org/`;
const tokenResponse = {
  access_token: "extension-access-token",
  expires_in: 900,
  refresh_token: "new-refresh-token",
  refresh_expires_in: 2_592_000,
};

let localStorage: Record<string, unknown>;
let sessionStorage: Record<string, unknown>;
let launchAuthFlow: ReturnType<typeof vi.fn>;

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
  } as Response;
}

function setTokens(
  overrides: Partial<{
    accessToken: string;
    accessExpiresAt: number;
    refreshToken: string;
    refreshExpiresAt: number;
    clientId: string;
  }> = {},
) {
  localStorage.extensionAuthTokens = {
    accessToken: "old-access-token",
    accessExpiresAt: Date.now() + 60_000,
    refreshToken: "old-refresh-token",
    refreshExpiresAt: Date.now() + 86_400_000,
    clientId,
    ...overrides,
  };
}

beforeEach(() => {
  localStorage = {};
  sessionStorage = {};
  launchAuthFlow = vi.fn(async ({ url }: { url: string }) => {
    const authorization = new URL(url);
    return `${redirectUri}?code=${"K".repeat(43)}&state=${authorization.searchParams.get("state")}`;
  });
  const storageArea = (data: Record<string, unknown>) => ({
    set: vi.fn(async (values: Record<string, unknown>) => Object.assign(data, values)),
    get: vi.fn(async (key: string) => ({ [key]: data[key] })),
    remove: vi.fn(async (key: string) => {
      delete data[key];
    }),
  });
  vi.stubGlobal("chrome", {
    runtime: { id: clientId },
    identity: {
      getRedirectURL: () => redirectUri,
      launchWebAuthFlow: launchAuthFlow,
    },
    storage: {
      local: storageArea(localStorage),
      session: storageArea(sessionStorage),
    },
  });
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("extension token lifecycle", () => {
  it("keeps the verifier out of the authorization URL and stores the exchanged tokens", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response(tokenResponse));

    await connectExtensionAccount();

    const authorizationUrl = new URL(launchAuthFlow.mock.calls[0][0].url);
    expect(authorizationUrl.searchParams.has("code_verifier")).toBe(false);
    expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(Object.keys(sessionStorage)).toHaveLength(0);
    expect(localStorage.extensionAuthTokens).toMatchObject({
      accessToken: tokenResponse.access_token,
      refreshToken: tokenResponse.refresh_token,
      clientId,
    });
    expect(vi.mocked(fetch).mock.calls[0][1]?.body).toContain("code_verifier");
  });

  it("opens the website's success page once after connecting, without secrets in its URL", async () => {
    const create = vi.fn().mockResolvedValue({});
    vi.stubGlobal("chrome", { ...(globalThis as { chrome: object }).chrome, tabs: { create } });
    vi.mocked(fetch).mockResolvedValue(response(tokenResponse));
    await Promise.all([connectExtensionAccount(), connectExtensionAccount()]);
    expect(create).toHaveBeenCalledTimes(1);
    const url = String(create.mock.calls[0][0].url);
    expect(new URL(url).pathname).toBe("/app/extension-connected");
    expect(url).not.toMatch(/code|token|state/i);
  });

  it("opens no page when the website itself started the connection", async () => {
    const create = vi.fn().mockResolvedValue({});
    vi.stubGlobal("chrome", { ...(globalThis as { chrome: object }).chrome, tabs: { create } });
    vi.mocked(fetch).mockResolvedValue(response(tokenResponse));
    await connectExtensionAccount({ openConnectedPage: false });
    expect(localStorage.extensionAuthTokens).toBeDefined();
    expect(create).not.toHaveBeenCalled();
  });

  it("stays connected when the success page cannot be opened", async () => {
    const create = vi.fn().mockRejectedValue(new Error("no window"));
    vi.stubGlobal("chrome", { ...(globalThis as { chrome: object }).chrome, tabs: { create } });
    vi.mocked(fetch).mockResolvedValue(response(tokenResponse));
    await expect(connectExtensionAccount()).resolves.toBeUndefined();
    expect(localStorage.extensionAuthTokens).toBeDefined();
  });

  it("does not open the page when authorization fails", async () => {
    const create = vi.fn();
    vi.stubGlobal("chrome", { ...(globalThis as { chrome: object }).chrome, tabs: { create } });
    launchAuthFlow.mockResolvedValue(undefined);
    await expect(connectExtensionAccount()).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();
  });

  it("joins a running authorization instead of opening a second sign-in window", async () => {
    vi.mocked(fetch).mockResolvedValue(response(tokenResponse));
    await Promise.all([connectExtensionAccount(), connectExtensionAccount()]);
    expect(launchAuthFlow).toHaveBeenCalledTimes(1);
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("/extension/token"))).toHaveLength(1);
  });

  it("keeps the tokens and reports the wait when a refresh is rate limited", async () => {
    setTokens({ accessExpiresAt: Date.now() - 1_000 });
    const limited = { ...response({ detail: "slow down" }, 429), headers: new Headers({ "Retry-After": "42" }) };
    vi.mocked(fetch).mockResolvedValueOnce(limited as Response);

    await expect(getValidAccessToken()).rejects.toThrow("Try again in 42 seconds");
    expect(localStorage.extensionAuthTokens).toBeDefined();
  });

  it("keeps the tokens when the server cannot be reached during a refresh", async () => {
    setTokens({ accessExpiresAt: Date.now() - 1_000 });
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(getValidAccessToken()).rejects.toThrow("could not reach the server");
    expect(localStorage.extensionAuthTokens).toBeDefined();
  });

  it("rejects a callback with a different state without exchanging the code", async () => {
    launchAuthFlow.mockResolvedValueOnce(`${redirectUri}?code=${"K".repeat(43)}&state=wrong`);

    await expect(connectExtensionAccount()).rejects.toThrow(/could not be verified/);

    expect(fetch).not.toHaveBeenCalled();
    expect(Object.keys(sessionStorage)).toHaveLength(0);
  });

  it("rotates an expiring access token before calling the protected API", async () => {
    setTokens({ accessExpiresAt: Date.now() - 1_000 });
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(tokenResponse))
      .mockResolvedValueOnce(
        response({ user_id: "user-id", session_id: "session-id", client_id: clientId, scope: "capture:read" }),
      );

    const session = await getExtensionSession();

    expect(session?.user_id).toBe("user-id");
    expect(vi.mocked(fetch).mock.calls[0][0]).toContain("/extension/refresh");
    expect(vi.mocked(fetch).mock.calls[1][1]?.headers).toEqual({
      Authorization: `Bearer ${tokenResponse.access_token}`,
    });
    expect(localStorage.extensionAuthTokens).toMatchObject({
      refreshToken: tokenResponse.refresh_token,
    });
  });

  it("shares one refresh request between simultaneous extension API checks", async () => {
    setTokens({ accessExpiresAt: Date.now() - 1_000 });
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(tokenResponse))
      .mockResolvedValueOnce(
        response({ user_id: "user-id", session_id: "session-id", client_id: clientId, scope: "capture:read" }),
      )
      .mockResolvedValueOnce(
        response({ user_id: "user-id", session_id: "session-id", client_id: clientId, scope: "capture:read" }),
      );

    await Promise.all([getExtensionSession(), getExtensionSession()]);

    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("/extension/refresh"))).toHaveLength(1);
  });

  it("never sends a refresh token another caller already rotated (replay would revoke the session)", async () => {
    setTokens({ accessExpiresAt: Date.now() + 600_000 });
    const sessionBody = { user_id: "user-id", session_id: "session-id", client_id: clientId, scope: "capture:read" };
    const refreshBodies: string[] = [];
    let sessionCalls = 0;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).includes("/extension/refresh")) {
        refreshBodies.push(String(init?.body));
        return response(tokenResponse);
      }
      sessionCalls += 1;
      if (sessionCalls === 1) {
        // Another action (e.g. the popup loading workspaces) refreshes while this check is in flight.
        await getValidAccessToken(true);
        return response({ detail: "expired" }, 401);
      }
      return response(sessionBody);
    });

    const session = await getExtensionSession();

    expect(session?.user_id).toBe("user-id");
    expect(refreshBodies).toHaveLength(1);
    expect(refreshBodies[0]).toContain("old-refresh-token");
    expect(localStorage.extensionAuthTokens).toMatchObject({ refreshToken: tokenResponse.refresh_token });
  });

  it("clears local tokens after a rejected refresh and treats the extension as disconnected", async () => {
    setTokens({ accessExpiresAt: Date.now() - 1_000 });
    vi.mocked(fetch).mockResolvedValueOnce(response({ detail: "invalid refresh token" }, 400));

    expect(await getExtensionSession()).toBeNull();
    expect(localStorage.extensionAuthTokens).toBeUndefined();
  });

  it("revokes the session and clears extension tokens on disconnect", async () => {
    setTokens();
    vi.mocked(fetch).mockResolvedValueOnce(response({ revoked: true }));
    const createTab = vi.fn().mockResolvedValue({});
    vi.stubGlobal("chrome", { ...(globalThis as { chrome: object }).chrome, tabs: { create: createTab } });

    await disconnectExtensionAccount();

    expect(vi.mocked(fetch).mock.calls[0][0]).toContain("/extension/logout");
    expect(vi.mocked(fetch).mock.calls[0][1]?.body).toContain("old-refresh-token");
    expect(localStorage.extensionAuthTokens).toBeUndefined();
    expect(new URL(String(createTab.mock.calls[0][0].url)).searchParams.get("disconnected")).toBe("1");
  });

  describe("rate limiting (429)", () => {
    it("shows a wait-and-retry message when connecting is rate limited, storing nothing", async () => {
      vi.mocked(fetch).mockResolvedValue(response({ detail: "Too many requests. Try again later." }, 429));
      await expect(connectExtensionAccount()).rejects.toThrow("Too many attempts. Wait a minute and try again.");
      expect(localStorage.extensionAuthTokens).toBeUndefined();
    });

    it("keeps the tokens when a refresh is rate limited (it is not a revoked session)", async () => {
      setTokens({ accessExpiresAt: Date.now() - 1_000 });
      vi.mocked(fetch).mockResolvedValue(response({}, 429));
      await expect(getValidAccessToken()).rejects.toThrow("Too many attempts");
      expect(localStorage.extensionAuthTokens).toMatchObject({ refreshToken: "old-refresh-token" });
    });

    it("does not pretend to disconnect when logout is rate limited: tokens stay for a retry", async () => {
      setTokens();
      vi.mocked(fetch).mockResolvedValue(response({}, 429));
      await expect(disconnectExtensionAccount()).rejects.toThrow("Too many attempts");
      expect(localStorage.extensionAuthTokens).toBeDefined();
    });
  });

  describe("network failure", () => {
    it("reports an unreachable server with a readable message instead of a raw fetch error", async () => {
      setTokens();
      vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));
      await expect(getExtensionSession()).rejects.toThrow("We could not reach the server");
      expect(localStorage.extensionAuthTokens).toBeDefined(); // being offline never signs you out
    });
  });

  describe("getValidAccessToken", () => {
    it("returns null when never connected", async () => {
      expect(await getValidAccessToken()).toBeNull();
    });

    it("returns the stored token while it is not about to expire, without any request", async () => {
      setTokens({ accessExpiresAt: Date.now() + 600_000 });
      expect(await getValidAccessToken()).toBe("old-access-token");
      expect(fetch).not.toHaveBeenCalled();
    });

    it("refreshes an expiring token, or any token when forced, and stores the rotated pair", async () => {
      setTokens({ accessExpiresAt: Date.now() - 1_000 });
      vi.mocked(fetch).mockResolvedValue(response(tokenResponse));
      expect(await getValidAccessToken()).toBe(tokenResponse.access_token);
      expect(localStorage.extensionAuthTokens).toMatchObject({ refreshToken: tokenResponse.refresh_token });

      setTokens({ accessExpiresAt: Date.now() + 600_000 });
      await getValidAccessToken(true);
      expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("/extension/refresh"))).toHaveLength(2);
    });

    it("clears the tokens and returns null for an expired refresh token or a revoked session", async () => {
      setTokens({ refreshExpiresAt: Date.now() - 1_000 });
      expect(await getValidAccessToken()).toBeNull();
      expect(localStorage.extensionAuthTokens).toBeUndefined();

      setTokens({ accessExpiresAt: Date.now() - 1_000 });
      vi.mocked(fetch).mockResolvedValueOnce(response({ detail: "revoked" }, 401));
      expect(await getValidAccessToken()).toBeNull();
      expect(localStorage.extensionAuthTokens).toBeUndefined();
    });
  });
});

describe("website-initiated pairing", () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  const code = "K".repeat(43);

  function sessionFor(user: string) {
    return response({ user_id: user, session_id: "s", client_id: clientId, scope: "capture:read" });
  }

  it("prepares a PKCE pair, keeps the verifier in session storage and exposes only the challenge", async () => {
    const request = await preparePairing(userId, false);

    expect(request).toMatchObject({ client_id: clientId, redirect_uri: redirectUri });
    expect(request.code_challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const pending = sessionStorage.pendingExtensionPairing as { codeVerifier: string; state: string };
    expect(pending.state).toBe(request.state);
    expect(JSON.stringify(request)).not.toContain(pending.codeVerifier);
  });

  it("refuses to replace another account unless the user confirmed, and does not store a pairing", async () => {
    setTokens({ accessExpiresAt: Date.now() + 600_000 });
    vi.mocked(fetch).mockResolvedValue(sessionFor(otherUserId));

    await expect(preparePairing(userId, false)).rejects.toMatchObject({ code: "account_mismatch" });
    expect(sessionStorage.pendingExtensionPairing).toBeUndefined();

    await expect(preparePairing(userId, true)).resolves.toMatchObject({ client_id: clientId });
  });

  it("exchanges the code with the stored verifier, stores the tokens and revokes the replaced session", async () => {
    setTokens({ accessExpiresAt: Date.now() + 600_000 });
    vi.mocked(fetch).mockResolvedValueOnce(sessionFor(otherUserId));
    const { state } = await preparePairing(userId, true);
    const verifier = (sessionStorage.pendingExtensionPairing as { codeVerifier: string }).codeVerifier;
    vi.mocked(fetch)
      .mockResolvedValueOnce(response(tokenResponse))
      .mockResolvedValueOnce(response({ revoked: true }));

    await completePairing(code, state);

    const [tokenCall, logoutCall] = vi.mocked(fetch).mock.calls.slice(1);
    expect(String(tokenCall[0])).toContain("/extension/token");
    expect(JSON.parse(String(tokenCall[1]?.body))).toMatchObject({ code, code_verifier: verifier, client_id: clientId });
    expect(String(logoutCall[0])).toContain("/extension/logout");
    expect(JSON.parse(String(logoutCall[1]?.body)).refresh_token).toBe("old-refresh-token");
    expect(localStorage.extensionAuthTokens).toMatchObject({ refreshToken: "new-refresh-token" });
    expect(sessionStorage.pendingExtensionPairing).toBeUndefined();
  });

  it("still connects when revoking the previous session fails", async () => {
    setTokens({ accessExpiresAt: Date.now() + 600_000 });
    vi.mocked(fetch).mockResolvedValueOnce(sessionFor(otherUserId));
    const { state } = await preparePairing(userId, true);
    vi.mocked(fetch).mockResolvedValueOnce(response(tokenResponse)).mockResolvedValueOnce(response({}, 503));

    await completePairing(code, state);

    expect(localStorage.extensionAuthTokens).toMatchObject({ refreshToken: "new-refresh-token" });
  });

  it("reports an expired or reused code (backend 400) and keeps the existing session", async () => {
    setTokens({ accessExpiresAt: Date.now() + 600_000 });
    vi.mocked(fetch).mockResolvedValueOnce(sessionFor(userId));
    const { state } = await preparePairing(userId, false);
    vi.mocked(fetch).mockResolvedValueOnce(response({ detail: "Invalid" }, 400));

    await expect(completePairing(code, state)).rejects.toBeInstanceOf(PairingError);
    expect(localStorage.extensionAuthTokens).toMatchObject({ refreshToken: "old-refresh-token" });
  });

  it("rejects a wrong state, a missing pairing and a pairing past its lifetime without calling the API", async () => {
    await expect(completePairing(code, "S".repeat(43))).rejects.toMatchObject({ code: "pairing_expired" });

    const { state } = await preparePairing(userId, false);
    await expect(completePairing(code, "X".repeat(43))).rejects.toMatchObject({ code: "pairing_expired" });

    // The failed attempt spent the pairing, so a later correct state cannot reuse it.
    await expect(completePairing(code, state)).rejects.toMatchObject({ code: "pairing_expired" });

    await preparePairing(userId, false);
    (sessionStorage.pendingExtensionPairing as { expiresAt: number }).expiresAt = Date.now() - 1;
    await expect(completePairing(code, state)).rejects.toMatchObject({ code: "pairing_expired" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
