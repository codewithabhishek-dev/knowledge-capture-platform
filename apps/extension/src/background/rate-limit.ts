/** The server's `Retry-After` (whole seconds), or null when it is missing or not a number. */
export function retryAfterSeconds(response: Response): number | null {
  const seconds = Number(response.headers.get("Retry-After"));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

export function rateLimitMessage(retryAfter: number | null): string {
  return retryAfter === null
    ? "Too many attempts. Wait a minute and try again."
    : `Too many attempts. Try again in ${retryAfter} second${retryAfter === 1 ? "" : "s"}.`;
}
