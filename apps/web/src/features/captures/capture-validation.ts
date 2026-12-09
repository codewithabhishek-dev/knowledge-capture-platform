import type { CaptureType } from "@knowledge-capture/shared";

// Mirrors the backend CaptureCreateRequest / CaptureUpdateRequest limits.
export const MAX_TITLE_LENGTH = 500;
export const MAX_CONTENT_LENGTH = 1_000_000;
export const MAX_SOURCE_URL_LENGTH = 2048;

export interface CaptureFormValues {
  workspaceId: string;
  captureType: CaptureType;
  title: string;
  content: string;
  sourceUrl: string;
}

export type CaptureFormErrors = Partial<Record<keyof CaptureFormValues, string>>;

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function validateCaptureForm(values: CaptureFormValues): CaptureFormErrors {
  const errors: CaptureFormErrors = {};
  const title = values.title.trim();
  const sourceUrl = values.sourceUrl.trim();

  if (!values.workspaceId) errors.workspaceId = "Choose a workspace.";
  if (!title) errors.title = "Enter a title.";
  else if (title.length > MAX_TITLE_LENGTH) errors.title = `Keep the title under ${MAX_TITLE_LENGTH} characters.`;

  if (!values.content.trim()) errors.content = "Add some content.";
  else if (values.content.length > MAX_CONTENT_LENGTH) errors.content = "This content is too long to save.";

  // Pages and selections always come from a URL; notes may omit it.
  if (sourceUrl) {
    if (sourceUrl.length > MAX_SOURCE_URL_LENGTH) errors.sourceUrl = "This URL is too long.";
    else if (!isHttpUrl(sourceUrl)) errors.sourceUrl = "Enter a full web address starting with http:// or https://.";
  } else if (values.captureType !== "note") {
    errors.sourceUrl = "Web captures need a source URL.";
  }
  return errors;
}
