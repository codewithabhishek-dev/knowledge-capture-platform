import { apiErrorMessage } from "@knowledge-capture/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { withTimeout } from "@/lib/with-timeout";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// A stalled request must end in an error the user can retry, never an endless skeleton.
// 20 s covers a cold backend start and the one-time creation of a new user's default workspace.
const REQUEST_TIMEOUT_MS = 20_000;
// Reading the local session is normally instant; it only hangs when the browser auth lock is stuck.
const SESSION_TIMEOUT_MS = 8_000;
const TIMEOUT_MESSAGE = "The server took too long to respond. Please try again.";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

type RequestInit = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown };

/** Sends one request with the given token; network failures and timeouts become ApiError. */
async function send(path: string, init: RequestInit, token: string): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body !== undefined && { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new ApiError(0, TIMEOUT_MESSAGE);
    }
    throw new ApiError(0, "We could not reach the server. Please try again.");
  }
}

/**
 * A token newer than the one the backend refused; undefined when there is none (signed out, offline).
 * Every refresh rotates the refresh token, so a refresh is done only when no other caller has
 * already obtained a newer token.
 */
async function newerToken(refused: string): Promise<string | undefined> {
  try {
    const { auth } = createSupabaseBrowserClient();
    const { data: current } = await withTimeout(auth.getSession(), SESSION_TIMEOUT_MS);
    const token = current.session?.access_token;
    if (token && token !== refused) return token;
    const { data: refreshed } = await withTimeout(auth.refreshSession(), SESSION_TIMEOUT_MS);
    return refreshed.session?.access_token;
  } catch {
    return undefined;
  }
}

// Parallel requests that all get a 401 share one refresh instead of each rotating the token again.
let pendingRefresh: { refused: string; promise: Promise<string | undefined> } | null = null;

function refreshAfterRefusal(refused: string): Promise<string | undefined> {
  if (pendingRefresh?.refused === refused) return pendingRefresh.promise;
  const promise = newerToken(refused).finally(() => {
    if (pendingRefresh?.promise === promise) pendingRefresh = null;
  });
  pendingRefresh = { refused, promise };
  return promise;
}

/** Calls the backend with the current Supabase access token. Throws ApiError on any failure. */
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let token: string | undefined;
  try {
    const { data } = await withTimeout(
      createSupabaseBrowserClient().auth.getSession(),
      SESSION_TIMEOUT_MS,
    );
    token = data.session?.access_token;
  } catch {
    throw new ApiError(0, TIMEOUT_MESSAGE);
  }
  if (!token) throw new ApiError(401, "You are signed out.");

  let response = await send(path, init, token);
  if (response.status === 401) {
    // The token may have expired between the session read and the backend check (or a refresh
    // raced another tab). Refresh once and retry: a 401 means the request was refused before any
    // work, so repeating a POST or DELETE cannot duplicate it. A second 401 is shown to the user.
    const fresh = await refreshAfterRefusal(token);
    if (fresh && fresh !== token) response = await send(path, init, fresh);
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, apiErrorMessage(body?.detail, response.status));
  }
  // DELETE answers 204 with no body.
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
