import type { Capture } from "@knowledge-capture/shared";
import { buildCapture, type CaptureDraft } from "./capture-input";
import type { PageInfo } from "./page-info";
import type { NewCapture } from "../background/capture-api";

/** The two API calls a save needs: the popup reaches them through the worker, the worker directly. */
export interface CaptureApi {
  createCapture(capture: NewCapture): Promise<Capture>;
  setCaptureTags(captureId: string, tagIds: string[]): Promise<unknown>;
}

/** A failed call; `status` is the HTTP status (0 = network, 401 = not connected). */
export type SaveError = Error & { status?: number };

export type SaveResult =
  | { status: "saved"; capture: Capture }
  // The capture exists on the server but its tags were not saved: retry with `created` set.
  | { status: "tags_failed"; capture: Capture; error: SaveError }
  | { status: "invalid"; message: string }
  | { status: "failed"; error: SaveError };

interface SaveInput {
  page: PageInfo;
  draft: CaptureDraft;
  /** The complete selected tag set (an empty array means no tags). */
  tagIds: string[];
  /** Idempotency key, fixed for one capture attempt so a repeated request cannot duplicate it. */
  clientCaptureId: string;
  /** Set when the capture was already created and only the tags need saving again. */
  created?: Capture;
}

/**
 * Saves a capture: create it first, then replace its tags, because tags can only be attached to
 * a capture that exists. Nothing is reported as saved until the backend confirmed it.
 */
export async function saveCapture(api: CaptureApi, input: SaveInput): Promise<SaveResult> {
  let capture = input.created;

  if (!capture) {
    const built = buildCapture(input.page, input.draft, input.clientCaptureId);
    if ("error" in built) return { status: "invalid", message: built.error };
    try {
      capture = await api.createCapture(built.capture);
    } catch (error) {
      return { status: "failed", error: error as SaveError };
    }
  }

  if (input.tagIds.length === 0) return { status: "saved", capture };
  try {
    await api.setCaptureTags(capture.id, input.tagIds);
  } catch (error) {
    return { status: "tags_failed", capture, error: error as SaveError };
  }
  return { status: "saved", capture };
}
