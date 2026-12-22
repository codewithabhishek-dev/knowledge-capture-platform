const INTERNAL_ORIGIN = "https://knowledge-capture.internal";

const extensionParameterNames = [
  "client_id",
  "redirect_uri",
  "response_type",
  "code_challenge",
  "code_challenge_method",
  "state",
  "scope",
] as const;

const GUEST_ONLY_PATHS = new Set(["/", "/auth/login", "/auth/register"]);

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY_PATHS.has(pathname);
}

export function isProtectedPath(pathname: string): boolean {
  return pathname === "/app" || pathname.startsWith("/app/") || pathname === "/auth/extension";
}

export function safeInternalPath(
  value: string | null | undefined,
  fallback = "/app",
): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }

  try {
    const target = new URL(value, INTERNAL_ORIGIN);
    if (target.origin !== INTERNAL_ORIGIN) {
      return fallback;
    }
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return fallback;
  }
}

export function getAuthRouteRedirect(
  pathname: string,
  searchParams: URLSearchParams,
  isAuthenticated: boolean,
): string | null {
  const guestOnlyPath = isGuestOnlyPath(pathname);

  if (!isAuthenticated && isProtectedPath(pathname)) {
    const search = searchParams.toString();
    const next = `${pathname}${search ? `?${search}` : ""}`;
    return `/auth/login?next=${encodeURIComponent(next)}`;
  }

  if (isAuthenticated && guestOnlyPath) {
    if (pathname === "/") return "/app";

    const destination = safeInternalPath(searchParams.get("next"));
    const destinationPath = new URL(destination, INTERNAL_ORIGIN).pathname;
    if (isGuestOnlyPath(destinationPath)) return "/app";
    return destination;
  }

  return null;
}

export function extensionAuthorizationPath(search: URLSearchParams): string {
  const params = new URLSearchParams();
  for (const name of extensionParameterNames) {
    const value = search.get(name);
    if (value !== null) {
      params.set(name, value);
    }
  }
  return `/auth/extension?${params.toString()}`;
}

// Mirrors backend/core/extension_clients.py; the backend stays authoritative. Chrome-family ids are
// 32 letters a-p. Firefox add-on ids are "name@domain" or "{uuid}", and Firefox derives the redirect
// host from a hash of the id (one label under extensions.allizom.org).
const CHROME_EXTENSION_ID = /^[a-p]{32}$/;
const FIREFOX_ADDON_ID =
  /^(?:[A-Za-z0-9._+-]{1,40}@[A-Za-z0-9.-]{1,23}|\{[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\})$/;
const FIREFOX_REDIRECT_HOST = /^[a-z0-9]{1,63}\.extensions\.allizom\.org$/;

function isExpectedExtensionHost(clientId: string, hostname: string): boolean {
  if (CHROME_EXTENSION_ID.test(clientId)) return hostname === `${clientId}.chromiumapp.org`;
  if (FIREFOX_ADDON_ID.test(clientId)) return FIREFOX_REDIRECT_HOST.test(hostname);
  return false;
}

export function validateExtensionAuthorization(search: URLSearchParams): string | null {
  const clientId = search.get("client_id");
  const redirectUri = search.get("redirect_uri");
  const responseType = search.get("response_type");
  const challenge = search.get("code_challenge");
  const challengeMethod = search.get("code_challenge_method");
  const state = search.get("state");

  if (
    !clientId ||
    !(CHROME_EXTENSION_ID.test(clientId) || FIREFOX_ADDON_ID.test(clientId)) ||
    !redirectUri ||
    responseType !== "code" ||
    !challenge ||
    !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
    challengeMethod !== "S256" ||
    !state ||
    !/^[A-Za-z0-9_-]{43,128}$/.test(state)
  ) {
    return "This extension authorization request is incomplete or invalid.";
  }

  try {
    const callback = new URL(redirectUri);
    if (
      callback.protocol !== "https:" ||
      !isExpectedExtensionHost(clientId, callback.hostname) ||
      callback.pathname !== "/" ||
      callback.search ||
      callback.hash
    ) {
      return "This extension authorization callback is not valid.";
    }
  } catch {
    return "This extension authorization callback is not valid.";
  }

  return null;
}

export function extensionAuthorizationRequest(search: URLSearchParams) {
  return {
    client_id: search.get("client_id") ?? "",
    redirect_uri: search.get("redirect_uri") ?? "",
    response_type: search.get("response_type") ?? "",
    code_challenge: search.get("code_challenge") ?? "",
    code_challenge_method: search.get("code_challenge_method") ?? "",
    state: search.get("state") ?? "",
    scope: search.get("scope") ?? "capture:read capture:write",
  };
}

export function isExpectedExtensionCallback(
  callbackUrl: string,
  redirectUri: string,
  expectedState: string,
): boolean {
  try {
    const callback = new URL(callbackUrl);
    const expected = new URL(redirectUri);
    return (
      callback.origin === expected.origin &&
      callback.pathname === expected.pathname &&
      callback.searchParams.getAll("state").length === 1 &&
      callback.searchParams.get("state") === expectedState
    );
  } catch {
    return false;
  }
}
