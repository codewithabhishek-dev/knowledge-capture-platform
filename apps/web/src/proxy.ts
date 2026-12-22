import { NextResponse, type NextRequest } from "next/server";
import { getAuthRouteRedirect, isProtectedPath } from "@/lib/auth-navigation";
import { updateSupabaseProxySession } from "@/lib/supabase/proxy-session";

const SESSION_CACHE_HEADERS = ["cache-control", "expires", "pragma"];

function copySessionHeaders(source: NextResponse, destination: NextResponse): void {
  for (const header of SESSION_CACHE_HEADERS) {
    const value = source.headers.get(header);
    if (value) destination.headers.set(header, value);
  }
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  let session: Awaited<ReturnType<typeof updateSupabaseProxySession>>;
  try {
    session = await updateSupabaseProxySession(request);
  } catch {
    // Supabase was slow or unreachable, so the sign-in could not be checked here. Let the page
    // load instead of answering 503: the client-side session check (useAuthSession) still
    // redirects signed-out users, and every API call is authorized by the backend (see S5).
    return NextResponse.next({ headers: { "Cache-Control": "private, no-store, max-age=0" } });
  }

  const { pathname } = request.nextUrl;
  // An expired but properly signed session is restored by the browser client (the only refresher),
  // so a protected page may load. Guest pages still treat it as signed out: if the session was
  // revoked, sending the user from /auth/login to /app would loop back to login.
  const authenticated =
    session.status === "valid" || (session.status === "expired" && isProtectedPath(pathname));
  const destination = getAuthRouteRedirect(pathname, request.nextUrl.searchParams, authenticated);
  if (!destination) return session.response;

  const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
  copySessionHeaders(session.response, redirectResponse);
  return redirectResponse;
}

export const config = {
  matcher: ["/", "/app/:path*", "/auth/login", "/auth/register", "/auth/extension"],
};
