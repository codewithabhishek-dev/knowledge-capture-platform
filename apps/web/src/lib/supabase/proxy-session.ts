import { createClient } from "@supabase/supabase-js";
import { combineChunks, stringFromBase64URL } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { withTimeout } from "@/lib/with-timeout";

// Verifying the token checks its signature against Supabase's public keys (a network call). Without
// a limit a slow Supabase blocks every page request.
const SESSION_VERIFY_TIMEOUT_MS = 5_000;

const INVALID_SESSION_STATUSES = new Set([400, 401, 403]);
const SESSION_CACHE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Expires: "0",
  Pragma: "no-cache",
};
// @supabase/ssr stores the session JSON base64url-encoded behind this prefix.
const BASE64_PREFIX = "base64-";

/**
 * - `valid`: a properly signed access token that has not expired.
 * - `expired`: properly signed but expired, with a refresh token present. The browser client can
 *   restore this session, so a protected page may load.
 * - `none`: no session, a forged or malformed token, or an expired token without a refresh token.
 */
export type ProxySessionStatus = "valid" | "expired" | "none";

interface StoredSession {
  accessToken: string;
  hasRefreshToken: boolean;
}

// The same default the Supabase client uses for its cookie name (see createClient in supabase-js).
function sessionCookieName(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
}

/** Reads the session cookie as it is. Nothing here contacts Supabase or changes a cookie. */
async function readStoredSession(request: NextRequest, supabaseUrl: string): Promise<StoredSession | null> {
  try {
    const cookies = new Map(request.cookies.getAll().map(({ name, value }) => [name, value]));
    const raw = await combineChunks(sessionCookieName(supabaseUrl), async (name) => cookies.get(name) ?? null);
    if (!raw) return null;
    const json = raw.startsWith(BASE64_PREFIX) ? stringFromBase64URL(raw.slice(BASE64_PREFIX.length)) : raw;
    const session = JSON.parse(json) as { access_token?: unknown; refresh_token?: unknown };
    if (typeof session.access_token !== "string" || !session.access_token) return null;
    return {
      accessToken: session.access_token,
      hasRefreshToken: typeof session.refresh_token === "string" && session.refresh_token.length > 0,
    };
  } catch {
    return null;
  }
}

/**
 * Tells the proxy whether the request carries a session. The proxy never refreshes tokens and never
 * writes cookies: Supabase rotates the refresh token on every refresh, so a second refresher (this
 * proxy next to the browser client) can present an already-used token, and a refresh whose
 * cookies are lost on an error path leaves the browser holding a used one. Either revokes the
 * whole session. The browser client is the only place that refreshes.
 */
export async function updateSupabaseProxySession(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase public environment variables are required for session validation.");
  }

  const response = NextResponse.next({ headers: SESSION_CACHE_HEADERS });
  const none = { response, status: "none" as ProxySessionStatus };

  const session = await readStoredSession(request, supabaseUrl);
  if (!session) return none;

  // A client that keeps no session and never refreshes: it only verifies the token it is given.
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // allowExpired: an expired token must still prove it was issued by Supabase (signature check),
  // so a forged token cannot pass as "restorable".
  const { data, error } = await withTimeout(
    supabase.auth.getClaims(session.accessToken, { allowExpired: true }),
    SESSION_VERIFY_TIMEOUT_MS,
  );

  if (error && !INVALID_SESSION_STATUSES.has(error.status ?? 0)) {
    throw error;
  }
  const claims = data?.claims;
  if (error || typeof claims?.sub !== "string") return none;

  // Supabase always sets `exp`; a signed token without one is not something it issued.
  if (typeof claims.exp !== "number") return none;
  if (claims.exp * 1000 > Date.now()) {
    return { response, status: "valid" as ProxySessionStatus };
  }
  return { response, status: (session.hasRefreshToken ? "expired" : "none") as ProxySessionStatus };
}
