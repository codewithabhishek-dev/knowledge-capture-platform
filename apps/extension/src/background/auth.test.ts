import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  connectExtensionAccount,
  disconnectExtensionAccount,
  getExtensionSession,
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

  it("clears local tokens after a rejected refresh and treats the extension as disconnected", async () => {
    setTokens({ accessExpiresAt: Date.now() - 1_000 });
    vi.mocked(fetch).mockResolvedValueOnce(response({ detail: "invalid refresh token" }, 400));

    expect(await getExtensionSession()).toBeNull();
    expect(localStorage.extensionAuthTokens).toBeUndefined();
  });

  it("revokes the session and clears extension tokens on disconnect", async () => {
    setTokens();
    vi.mocked(fetch).mockResolvedValueOnce(response({ revoked: true }));

    await disconnectExtensionAccount();

    expect(vi.mocked(fetch).mock.calls[0][0]).toContain("/extension/logout");
    expect(vi.mocked(fetch).mock.calls[0][1]?.body).toContain("old-refresh-token");
    expect(localStorage.extensionAuthTokens).toBeUndefined();
  });
});
