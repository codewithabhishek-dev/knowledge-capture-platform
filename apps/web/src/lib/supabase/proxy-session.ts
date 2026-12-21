import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { withTimeout } from "@/lib/with-timeout";

// Verifying the session calls Supabase Auth. Without a limit a slow Supabase blocks every page request.
const SESSION_VERIFY_TIMEOUT_MS = 5_000;

const INVALID_SESSION_STATUSES = new Set([400, 401, 403]);
const SESSION_CACHE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Expires: "0",
  Pragma: "no-cache",
};

function createPassThroughResponse(request: NextRequest): NextResponse {
  return NextResponse.next({ request, headers: SESSION_CACHE_HEADERS });
}

export async function updateSupabaseProxySession(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase public environment variables are required for session validation.");
  }

  let response = createPassThroughResponse(request);
  const cookies: CookieMethodsServer = {
    getAll: () => request.cookies.getAll(),
    setAll(cookiesToSet) {
      cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
      response = createPassThroughResponse(request);
      cookiesToSet.forEach(({ name, value, options }) => {
        response.cookies.set(name, value, options);
      });
    },
  };
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies,
  });

  const { data, error } = await withTimeout(supabase.auth.getClaims(), SESSION_VERIFY_TIMEOUT_MS);

  if (error && !INVALID_SESSION_STATUSES.has(error.status ?? 0)) {
    throw error;
  }

  return {
    response,
    authenticated: !error && typeof data?.claims?.sub === "string",
  };
}
