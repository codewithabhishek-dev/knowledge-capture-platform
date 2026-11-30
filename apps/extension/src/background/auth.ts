import { authorizationCodeFromCallback, generatePkce } from "./pkce";

const TOKEN_STORAGE_KEY = "extensionAuthTokens";
const PENDING_STORAGE_KEY = "pendingExtensionAuthorization";
const ACCESS_TOKEN_REFRESH_WINDOW_MS = 60_000;
const DEFAULT_SCOPE = "capture:read capture:write";

type StoredTokens = {
  accessToken: string;
  accessExpiresAt: number;
  refreshToken: string;
  refreshExpiresAt: number;
  clientId: string;
};

type PendingAuthorization = {
  codeVerifier: string;
  state: string;
};

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
};

type ExtensionSession = {
  user_id: string;
  session_id: string;
  client_id: string;
  scope: string;
};

let refreshInProgress: Promise<StoredTokens> | null = null;

export async function connectExtensionAccount(): Promise<void> {
  const clientId = chrome.runtime.id;
  const redirectUri = chrome.identity.getRedirectURL();
  const { codeVerifier, codeChallenge, state } = await generatePkce();
  const pending: PendingAuthorization = {
    codeVerifier,
    state,
  };
  await chrome.storage.session.set({ [PENDING_STORAGE_KEY]: pending });

  try {
    const authorizationUrl = new URL("/auth/extension", webAppUrl());
    authorizationUrl.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      state,
      scope: DEFAULT_SCOPE,
    }).toString();

    const callbackUrl = await chrome.identity.launchWebAuthFlow({
      url: authorizationUrl.toString(),
      interactive: true,
    });
    if (!callbackUrl) {
      throw new Error("Authorization was interrupted. Please try again.");
    }

    const code = authorizationCodeFromCallback(callbackUrl, redirectUri, pending.state);

    const response = await postJson<TokenResponse>("/extension/token", {
      grant_type: "authorization_code",
      code,
      code_verifier: pending.codeVerifier,
      client_id: clientId,
      redirect_uri: redirectUri,
    });
    await storeTokens(response, clientId);
  } finally {
    await chrome.storage.session.remove(PENDING_STORAGE_KEY);
  }
}

export async function getExtensionSession(): Promise<ExtensionSession | null> {
  const stored = await readTokens();
  if (!stored) return null;
  if (stored.refreshExpiresAt <= Date.now()) {
    await clearTokens();
    return null;
  }

  let tokens = stored;
  if (tokens.accessExpiresAt - Date.now() <= ACCESS_TOKEN_REFRESH_WINDOW_MS) {
    const refreshed = await refreshIfPossible(tokens);
    if (!refreshed) return null;
    tokens = refreshed;
  }

  let response = await fetchSession(tokens);
  if (response.status === 401) {
    const refreshed = await refreshIfPossible(tokens);
    if (!refreshed) return null;
    tokens = refreshed;
    response = await fetchSession(tokens);
  }

  if (response.status === 401) {
    await clearTokens();
    return null;
  }
  if (!response.ok) {
    throw new Error("The extension could not check its account connection.");
  }
  return (await response.json()) as ExtensionSession;
}

export async function disconnectExtensionAccount(): Promise<void> {
  const tokens = await readTokens();
  if (tokens) {
    try {
      await postJson<{ revoked: boolean }>("/extension/logout", {
        refresh_token: tokens.refreshToken,
        client_id: tokens.clientId,
      });
    } catch (error) {
      if (!(error instanceof ApiResponseError) || error.status >= 500) {
        throw new Error("The extension could not revoke its session. Check your connection and try again.");
      }
    }
  }
  await clearTokens();
  await chrome.storage.session.remove(PENDING_STORAGE_KEY);
}

async function fetchSession(tokens: StoredTokens): Promise<Response> {
  return fetch(apiUrl("/extension/session"), {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
}

async function refreshAccessToken(tokens: StoredTokens): Promise<StoredTokens> {
  if (!refreshInProgress) {
    refreshInProgress = postJson<TokenResponse>("/extension/refresh", {
      grant_type: "refresh_token",
      refresh_token: tokens.refreshToken,
      client_id: tokens.clientId,
    })
      .then((response) => storeTokens(response, tokens.clientId))
      .catch(async (error: unknown) => {
        if (error instanceof ApiResponseError && [400, 401].includes(error.status)) {
          await clearTokens();
        }
        throw error;
      })
      .finally(() => {
        refreshInProgress = null;
      });
  }
  return refreshInProgress;
}

async function refreshIfPossible(tokens: StoredTokens): Promise<StoredTokens | null> {
  try {
    return await refreshAccessToken(tokens);
  } catch (error) {
    if (error instanceof ApiResponseError && [400, 401].includes(error.status)) {
      return null;
    }
    throw error;
  }
}

async function storeTokens(response: TokenResponse, clientId: string): Promise<StoredTokens> {
  const tokens: StoredTokens = {
    accessToken: response.access_token,
    accessExpiresAt: Date.now() + response.expires_in * 1000,
    refreshToken: response.refresh_token,
    refreshExpiresAt: Date.now() + response.refresh_expires_in * 1000,
    clientId,
  };
  await chrome.storage.local.set({ [TOKEN_STORAGE_KEY]: tokens });
  return tokens;
}

async function readTokens(): Promise<StoredTokens | null> {
  const values = await chrome.storage.local.get(TOKEN_STORAGE_KEY);
  return (values[TOKEN_STORAGE_KEY] as StoredTokens | undefined) ?? null;
}

async function clearTokens(): Promise<void> {
  await chrome.storage.local.remove(TOKEN_STORAGE_KEY);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiResponseError(response.status);
  }
  return (await response.json()) as T;
}

function apiUrl(path: string): string {
  return `${(import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "")}${path}`;
}

function webAppUrl(): string {
  return import.meta.env.VITE_WEB_APP_URL ?? "http://localhost:3000";
}

class ApiResponseError extends Error {
  constructor(readonly status: number) {
    super(`Extension API request failed with status ${status}`);
  }
}
