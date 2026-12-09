interface ValidationIssue {
  loc?: unknown[];
  msg?: string;
}

/**
 * User-facing text for a failed backend call. Backend errors are `{"detail": string}`, or for
 * 422 `{"detail": [{loc, msg, ...}]}`. Shared by the website and the browser extension so both
 * word errors the same way.
 */
export function apiErrorMessage(detail: unknown, status: number): string {
  if (status === 401) return "Your session has expired. Please sign in again.";
  if (typeof detail === "string") return detail;
  if (status === 422 && Array.isArray(detail) && detail.length > 0) {
    const { loc, msg } = detail[0] as ValidationIssue;
    const field = loc?.at(-1);
    const text = (msg ?? "").replace(/^Value error, /, "");
    if (text) return typeof field === "string" ? `${field}: ${text}` : text;
  }
  if (status === 422) return "Please check the values you entered.";
  return "Something went wrong. Please try again.";
}
