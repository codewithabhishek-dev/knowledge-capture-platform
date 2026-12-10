import type { Capture, CaptureContentFormat, CaptureType } from "@knowledge-capture/shared";
import { markdownToPlainText } from "@knowledge-capture/shared";

export const CAPTURE_TYPE_LABELS: Record<CaptureType, string> = {
  page: "Web page",
  selection: "Selection",
  note: "Note",
};

export const CONTENT_FORMAT_LABELS: Record<CaptureContentFormat, string> = {
  text: "Plain text",
  markdown: "Markdown",
  html: "HTML",
};

const PREVIEW_LENGTH = 180;

/** Short single-paragraph preview for list rows. HTML tags are stripped, never rendered. */
export function capturePreview(capture: Pick<Capture, "content" | "content_format">): string {
  const source = capture.content_format === "html"
    ? capture.content.replace(/<[^>]*>/g, " ")
    : capture.content_format === "markdown"
      ? markdownToPlainText(capture.content)
      : capture.content;
  const flat = source.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH).trimEnd()}…` : flat;
}
