import type { Capture, Tag, Workspace } from "@knowledge-capture/shared";

// The popup never sees tokens: every API call goes through the service worker, which owns them.

export class WorkerError extends Error {
  constructor(
    message: string,
    /** HTTP status of the failed API call: 401 not connected, 0 network, undefined other. */
    readonly status?: number,
  ) {
    super(message);
    this.name = "WorkerError";
  }
}

async function call<T>(message: Record<string, unknown>): Promise<T> {
  let reply: { data?: T; error?: string; status?: number } | undefined;
  try {
    reply = await chrome.runtime.sendMessage(message);
  } catch {
    throw new WorkerError("Could not contact the extension background service.", 0);
  }
  if (!reply || reply.error) throw new WorkerError(reply?.error ?? "No response from the extension.", reply?.status);
  return reply.data as T;
}

export interface AuthStatus {
  connected: boolean;
  user_id?: string;
}

export const worker = {
  authStatus: () => call<AuthStatus>({ type: "AUTH_STATUS" }),
  connect: () => call<AuthStatus>({ type: "AUTH_CONNECT" }),
  disconnect: () => call<AuthStatus>({ type: "AUTH_DISCONNECT" }),
  loadOrganization: () => call<{ workspaces: Workspace[]; tags: Tag[] }>({ type: "LOAD_ORGANIZATION" }),
  createCapture: (capture: unknown) => call<Capture>({ type: "CREATE_CAPTURE", capture }),
  setCaptureTags: (captureId: string, tagIds: string[]) =>
    call<Tag[]>({ type: "SET_CAPTURE_TAGS", captureId, tagIds }),
};

export type Worker = typeof worker;
