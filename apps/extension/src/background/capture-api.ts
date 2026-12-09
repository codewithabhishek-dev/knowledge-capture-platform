import type { Capture, CaptureContentFormat, CaptureType, Tag, Workspace } from "@knowledge-capture/shared";
import { apiRequest } from "./api";

// The API caps a page at 100; the popup shows one page, like the website's lists.
const PAGE = "?limit=100";

export interface NewCapture {
  /** Idempotency key: the server returns the original capture if the same key is sent again. */
  client_capture_id: string;
  workspace_id: string;
  capture_type: CaptureType;
  content_format: CaptureContentFormat;
  title: string;
  content: string;
  source_url: string;
  source_title: string | null;
  /** Optional: the page's icon. A missing icon never blocks a save. */
  source_favicon_url: string | null;
}

/** Workspaces and tags are loaded together: the popup needs both before it can save. */
export async function loadOrganization(): Promise<{ workspaces: Workspace[]; tags: Tag[] }> {
  const [workspaces, tags] = await Promise.all([
    apiRequest<Workspace[]>(`/workspaces${PAGE}`),
    apiRequest<Tag[]>(`/tags${PAGE}`),
  ]);
  return { workspaces, tags };
}

export function createCapture(capture: NewCapture): Promise<Capture> {
  return apiRequest<Capture>("/captures", { method: "POST", body: capture });
}

/** PUT replaces the capture's whole tag set, so callers always pass the complete selection. */
export function replaceCaptureTags(captureId: string, tagIds: string[]): Promise<Tag[]> {
  return apiRequest<Tag[]>(`/captures/${encodeURIComponent(captureId)}/tags`, {
    method: "PUT",
    body: { tag_ids: tagIds },
  });
}
