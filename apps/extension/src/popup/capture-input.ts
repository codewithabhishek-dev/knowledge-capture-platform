import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH, MAX_URL_LENGTH, isHttpUrl, type PageInfo } from "./page-info";
import type { NewCapture } from "../background/capture-api";
import type { Workspace } from "@knowledge-capture/shared";

export interface CaptureDraft {
  title: string;
  workspaceId: string;
}

/**
 * Builds the request body for a selection capture, or returns the reason it cannot be saved.
 * Field mapping (see the capture API contract): the selected text is the content, the page's own
 * title and address are kept as `source_title` and `source_url`, and the capture type is
 * "selection". The user may rename the capture, but the original page title is preserved.
 */
export function buildCapture(
  page: PageInfo,
  draft: CaptureDraft,
  clientCaptureId: string,
): { capture: NewCapture } | { error: string } {
  const title = draft.title.trim();
  if (!page.selection) return { error: "Select some text on the page first." };
  if (page.selection.length > MAX_CONTENT_LENGTH) return { error: "The selection is too long to save (over 1,000,000 characters)." };
  if (!title) return { error: "Enter a title." };
  if (title.length > MAX_TITLE_LENGTH) return { error: `Keep the title under ${MAX_TITLE_LENGTH} characters.` };
  if (!draft.workspaceId) return { error: "Choose a workspace." };
  if (page.url.length > MAX_URL_LENGTH || !isHttpUrl(page.url)) return { error: "This page's address cannot be saved." };

  return {
    capture: {
      client_capture_id: clientCaptureId,
      workspace_id: draft.workspaceId,
      capture_type: "selection",
      content_format: "text",
      title,
      content: page.selection,
      source_url: page.url,
      source_title: page.title.slice(0, MAX_TITLE_LENGTH) || null,
      source_favicon_url: page.faviconUrl,
    },
  };
}

/** The workspace a capture goes to unless the user picks another: the default one, as on the website. */
export function pickDefaultWorkspace(workspaces: Workspace[]): Workspace | undefined {
  return workspaces.find((workspace) => workspace.is_default) ?? workspaces[0];
}
