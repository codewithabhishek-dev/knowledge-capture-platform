import { safeFaviconUrl } from "@knowledge-capture/shared";
import type { NewCapture } from "./capture-api";

// Requests from the popup are validated here even though only extension pages may send them,
// so a malformed message becomes a clear error instead of a bad API call.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Names the first capture field that failed validation, so the error can say what was wrong. */
function invalidCaptureField(v: Record<string, unknown>): string {
  if (!isUuid(v.client_capture_id)) return "client_capture_id";
  if (!isUuid(v.workspace_id)) return "workspace_id";
  if (v.capture_type !== "selection") return "capture_type";
  if (v.content_format !== "text" && v.content_format !== "markdown") return "content_format";
  if (typeof v.title !== "string") return "title";
  if (typeof v.content !== "string") return "content";
  if (typeof v.source_url !== "string") return "source_url";
  return "source_title";
}

export function parseNewCapture(value: unknown): NewCapture {
  const v = (value ?? {}) as Record<string, unknown>;
  if (
    !isUuid(v.client_capture_id) ||
    !isUuid(v.workspace_id) ||
    v.capture_type !== "selection" ||
    (v.content_format !== "text" && v.content_format !== "markdown") ||
    typeof v.title !== "string" ||
    typeof v.content !== "string" ||
    typeof v.source_url !== "string" ||
    !(v.source_title === null || typeof v.source_title === "string")
  ) {
    // Only the field name is reported, never its value (the capture is the user's text).
    throw new Error(`The capture could not be read (${invalidCaptureField(v)}). Please reopen the popup and try again.`);
  }
  return {
    client_capture_id: v.client_capture_id,
    workspace_id: v.workspace_id,
    capture_type: "selection",
    content_format: v.content_format,
    title: v.title,
    content: v.content,
    source_url: v.source_url,
    source_title: v.source_title,
    // Never fail a capture over its icon: anything unsafe or malformed is dropped, not rejected.
    source_favicon_url: typeof v.source_favicon_url === "string" ? safeFaviconUrl(v.source_favicon_url) : null,
  };
}

export function parseTagSet(value: unknown): { captureId: string; tagIds: string[] } {
  const v = (value ?? {}) as Record<string, unknown>;
  if (!isUuid(v.captureId) || !Array.isArray(v.tagIds) || !v.tagIds.every(isUuid)) {
    throw new Error("The tag selection could not be read. Please try again.");
  }
  return { captureId: v.captureId, tagIds: v.tagIds as string[] };
}

export function parsePrepareConnect(value: unknown): { userId: string; replace: boolean } {
  const v = (value ?? {}) as Record<string, unknown>;
  if (!isUuid(v.userId)) throw new Error("The connection request could not be read.");
  return { userId: v.userId, replace: v.replace === true };
}

// Same shape the backend issues (43 URL-safe characters); anything else is rejected before any API call.
const OPAQUE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function parseConnectAccount(value: unknown): { code: string; state: string } {
  const v = (value ?? {}) as Record<string, unknown>;
  if (typeof v.code !== "string" || !OPAQUE_TOKEN.test(v.code) || typeof v.state !== "string" || !OPAQUE_TOKEN.test(v.state)) {
    throw new Error("The connection request could not be read.");
  }
  return { code: v.code, state: v.state };
}
