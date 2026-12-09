import type { Capture } from "@knowledge-capture/shared";
import type { CaptureInput } from "@/features/captures/use-captures";

/** The subset of `next` that differs from the stored capture, for a PATCH body. */
export function buildCaptureChanges(capture: Capture, next: CaptureInput): Partial<CaptureInput> {
  const changes: Partial<CaptureInput> = {};
  if (next.workspace_id !== capture.workspace_id) changes.workspace_id = next.workspace_id;
  if (next.content_format !== capture.content_format) changes.content_format = next.content_format;
  if (next.title !== capture.title) changes.title = next.title;
  if (next.content !== capture.content) changes.content = next.content;
  if (next.source_url !== capture.source_url) changes.source_url = next.source_url;
  // capture_type is not editable in the UI, so it is never sent.
  return changes;
}
