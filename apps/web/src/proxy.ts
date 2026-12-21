import { NextResponse, type NextRequest } from "next/server";
import { getAuthRouteRedirect } from "@/lib/auth-navigation";
import { updateSupabaseProxySession } from "@/lib/supabase/proxy-session";

const SESSION_CACHE_HEADERS = ["cache-control", "expires", "pragma"];

function copySessionResponse(source: NextResponse, destination: NextResponse): void {
  for (const cookie of source.cookies.getAll()) {
    destination.cookies.set(cookie);
  }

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

  const destination = getAuthRouteRedirect(
    request.nextUrl.pathname,
    request.nextUrl.searchParams,
    session.authenticated,
  );
  if (!destination) return session.response;

  const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
  copySessionResponse(session.response, redirectResponse);
  return redirectResponse;
}

export const config = {
  matcher: ["/", "/app/:path*", "/auth/login", "/auth/register", "/auth/extension"],
};
