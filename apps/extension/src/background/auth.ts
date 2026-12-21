import { authorizationCodeFromCallback, generatePkce } from "./pkce";
import { rateLimitMessage, retryAfterSeconds } from "./rate-limit";

const TOKEN_STORAGE_KEY = "extensionAuthTokens";
const PENDING_STORAGE_KEY = "pendingExtensionAuthorization";
const PAIRING_STORAGE_KEY = "pendingExtensionPairing";
// Matches the backend's authorization-code lifetime: a pairing that outlives its code is useless.
const PAIRING_LIFETIME_MS = 120_000;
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

type PendingPairing = PendingAuthorization & { expiresAt: number };

export type PairingErrorCode = "account_mismatch" | "pairing_expired";

/** A pairing request the extension refuses; `code` lets the website show the matching prompt. */
export class PairingError extends Error {
  constructor(
    readonly code: PairingErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export type PairingRequest = {
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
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

// Serializes token refreshes (see refreshAccessToken).
let refreshQueue: Promise<void> = Promise.resolve();
let connectInProgress: Promise<void> | null = null;

/**
 * Runs the authorization flow. The popup closes when the sign-in window takes focus, so the user
 * can reopen it (or right-click again) while a flow is still running: those calls join the
 * running flow instead of starting a second one, which would overwrite the pending PKCE state.
 */
export function connectExtensionAccount(options: { openConnectedPage?: boolean } = {}): Promise<void> {
  // A connect started from the website must not navigate: the user is already on the website
  // and sees the new status in place. Joined calls share the flow that is already running.
  connectInProgress ??= runAuthorizationFlow(options.openConnectedPage ?? true).finally(() => {
    connectInProgress = null;
  });
  return connectInProgress;
}

const CONNECTED_PATH = "/app/extension-connected";
const DISCONNECTED_PATH = "/app/extension-connected?disconnected=1";

async function runAuthorizationFlow(showConnectedPage: boolean): Promise<void> {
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
  if (showConnectedPage) await openConnectedPage();
}

// The sign-in window closes the moment the website redirects to the extension's callback, so the
// website cannot show its own success message. Once the tokens are stored, show it in a normal tab.
// The URL comes from the build configuration and carries no codes or tokens. This runs once per
// completed flow (joined calls share it), and a failure here never undoes the connection.
async function openConnectedPage(): Promise<void> {
  try {
    await chrome.tabs.create({ url: new URL(CONNECTED_PATH, webAppUrl()).toString() });
  } catch {
    // The popup still shows "Connected"; the tab is a convenience.
  }
}

/**
 * Website-initiated connect, step 1 of 2. Creates the PKCE pair and returns only its public half;
 * the website uses it to obtain an authorization code for the signed-in user (`/extension/authorize`)
 * and hands the code back through `completePairing`. The verifier never leaves the extension.
 *
 * `expectedUserId` is the website user's id, used only to avoid silently replacing another
 * account. It grants nothing: the backend binds the code to the user who authenticated.
 */
export async function preparePairing(expectedUserId: string, replace: boolean): Promise<PairingRequest> {
  const current = await getExtensionSession();
  if (current && current.user_id !== expectedUserId && !replace) {
    throw new PairingError("account_mismatch", "The extension is connected to a different account.");
  }
  const { codeVerifier, codeChallenge, state } = await generatePkce();
  const pending: PendingPairing = { codeVerifier, state, expiresAt: Date.now() + PAIRING_LIFETIME_MS };
  await chrome.storage.session.set({ [PAIRING_STORAGE_KEY]: pending });
  return {
    client_id: chrome.runtime.id,
    redirect_uri: chrome.identity.getRedirectURL(),
    code_challenge: codeChallenge,
    state,
  };
}

/**
 * Step 2: exchanges the website's authorization code for tokens (the normal `/extension/token`
 * exchange, so the backend checks expiry, single use, client and PKCE). A previous session is
 * revoked once the new one is stored.
 */
export async function completePairing(code: string, state: string): Promise<void> {
  const values = await chrome.storage.session.get(PAIRING_STORAGE_KEY);
  const pending = values[PAIRING_STORAGE_KEY] as PendingPairing | undefined;
  // A pairing is single use even when the exchange fails: the code is spent either way.
  await chrome.storage.session.remove(PAIRING_STORAGE_KEY);
  if (!pending || pending.expiresAt <= Date.now() || pending.state !== state) {
    throw new PairingError("pairing_expired", "The connection request expired. Please try again.");
  }

  const clientId = chrome.runtime.id;
  let response: TokenResponse;
  try {
    response = await postJson<TokenResponse>("/extension/token", {
      grant_type: "authorization_code",
      code,
      code_verifier: pending.codeVerifier,
      client_id: clientId,
      redirect_uri: chrome.identity.getRedirectURL(),
    });
  } catch (error) {
    // 400 means the backend refused the code: expired, already used, or not issued for this extension.
    if (error instanceof ApiResponseError && error.status === 400) {
      throw new PairingError("pairing_expired", "The connection request expired. Please try again.");
    }
    throw error;
  }
  const previous = await readTokens();
  await storeTokens(response, clientId);
  if (previous) {
    // The new session is already stored, so failing to revoke the old one must not fail the
    // connect; the old session simply expires on its own (30 days at most).
    await revokeSession(previous).catch(() => undefined);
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

/**
 * An access token that is valid now, refreshed first when it is about to expire (or when
 * `forceRefresh` is set, after the API answered 401). Null means the extension is not
 * connected (never connected, session expired, or revoked).
 */
export async function getValidAccessToken(forceRefresh = false): Promise<string | null> {
  const stored = await readTokens();
  if (!stored) return null;
  if (stored.refreshExpiresAt <= Date.now()) {
    await clearTokens();
    return null;
  }
  if (!forceRefresh && stored.accessExpiresAt - Date.now() > ACCESS_TOKEN_REFRESH_WINDOW_MS) {
    return stored.accessToken;
  }
  const refreshed = await refreshIfPossible(stored);
  return refreshed?.accessToken ?? null;
}

export async function disconnectExtensionAccount(): Promise<void> {
  const tokens = await readTokens();
  if (tokens) await revokeSession(tokens);
  await clearTokens();
  await chrome.storage.session.remove(PENDING_STORAGE_KEY);
  await openDisconnectedPage();
}

/** Revokes a session on the backend; throws when it could not be confirmed revoked or retried. */
async function revokeSession(tokens: StoredTokens): Promise<void> {
  try {
    await postJson<{ revoked: boolean }>("/extension/logout", {
      refresh_token: tokens.refreshToken,
      client_id: tokens.clientId,
    });
  } catch (error) {
    // A rate-limited (429) logout did not revoke anything, so keep the tokens and let the
    // user retry instead of reporting a disconnect that left the session active.
    if (error instanceof ApiResponseError && error.status === 429) throw error;
    if (!(error instanceof ApiResponseError) || error.status >= 500) {
      throw new Error("The extension could not revoke its session. Check your connection and try again.");
    }
  }
}

async function openDisconnectedPage(): Promise<void> {
  try {
    await chrome.tabs.create({ url: new URL(DISCONNECTED_PATH, webAppUrl()).toString() });
  } catch {
    // The extension is already disconnected; the website prompt is a convenience.
  }
}

async function fetchSession(tokens: StoredTokens): Promise<Response> {
  return fetchApi("/extension/session", {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
}

/**
 * Refreshes the tokens, one refresh at a time. Refresh tokens rotate and reusing a used one
 * revokes the whole session, so a caller must never send a refresh token that another caller
 * already rotated. Each refresh therefore re-reads storage once it holds the turn: if the stored
 * refresh token is no longer the one the caller saw, someone else already refreshed and their
 * result is used instead of sending the old token again.
 */
function refreshAccessToken(seen: StoredTokens): Promise<StoredTokens> {
  const turn = refreshQueue.then(() => refreshOnce(seen));
  // The queue must keep running after a failed refresh; each caller still gets its own error.
  refreshQueue = turn.then(
    () => undefined,
    () => undefined,
  );
  return turn;
}

async function refreshOnce(seen: StoredTokens): Promise<StoredTokens> {
  const current = await readTokens();
  // Cleared meanwhile (disconnect, or a rejected refresh): there is nothing left to refresh.
  if (!current) throw new ApiResponseError(401);
  if (current.refreshToken !== seen.refreshToken) return current;

  try {
    const response = await postJson<TokenResponse>("/extension/refresh", {
      grant_type: "refresh_token",
      refresh_token: current.refreshToken,
      client_id: current.clientId,
    });
    return await storeTokens(response, current.clientId);
  } catch (error) {
    if (error instanceof ApiResponseError && [400, 401].includes(error.status)) {
      await clearTokens();
    }
    throw error;
  }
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
  const response = await fetchApi(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiResponseError(response.status, retryAfterSeconds(response));
  }
  return (await response.json()) as T;
}

/** `fetch` to the API, turning a network failure into a message the popup can show as is. */
async function fetchApi(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(apiUrl(path), init);
  } catch (error) {
    throw new Error("We could not reach the server. Check your connection and try again.", { cause: error });
  }
}

export function apiUrl(path: string): string {
  return `${(import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "")}${path}`;
}

function webAppUrl(): string {
  return import.meta.env.VITE_WEB_APP_URL ?? "http://localhost:3000";
}

/** The only website origin allowed to ask the extension to connect (see externally_connectable). */
export function webAppOrigin(): string {
  return new URL(webAppUrl()).origin;
}

class ApiResponseError extends Error {
  constructor(
    readonly status: number,
    retryAfter: number | null = null,
  ) {
    super(
      status === 429 ? rateLimitMessage(retryAfter) : `Extension API request failed with status ${status}`,
    );
  }
}
