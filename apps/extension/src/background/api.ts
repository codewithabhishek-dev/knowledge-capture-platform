import { apiErrorMessage } from "@knowledge-capture/shared";
import { apiUrl, getValidAccessToken } from "./auth";
import { rateLimitMessage, retryAfterSeconds } from "./rate-limit";

/** A failed backend call. `status` 0 means the server could not be reached; 401 means not connected. */
export class ExtensionApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ExtensionApiError";
  }
}

const NOT_CONNECTED = "Connect your account to continue.";

type RequestInit = { method?: "GET" | "POST" | "PUT"; body?: unknown };

/**
 * Calls the shared capture API with the extension's own access token. If the API answers 401 the
 * token is refreshed once and the call repeated; a second 401 means the session is gone.
 * The token never leaves the service worker.
 */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let token = await getValidAccessToken();
  if (!token) throw new ExtensionApiError(401, NOT_CONNECTED);

  let response = await send(path, init, token);
  if (response.status === 401) {
    token = await getValidAccessToken(true);
    if (!token) throw new ExtensionApiError(401, NOT_CONNECTED);
    response = await send(path, init, token);
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    const message =
      response.status === 429
        ? rateLimitMessage(retryAfterSeconds(response))
        : apiErrorMessage(body?.detail, response.status);
    throw new ExtensionApiError(response.status, message);
  }
  return (await response.json()) as T;
}

async function send(path: string, init: RequestInit, token: string): Promise<Response> {
  try {
    return await fetch(apiUrl(path), {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body !== undefined && { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ExtensionApiError(0, "We could not reach the server. Please try again.");
  }
}
