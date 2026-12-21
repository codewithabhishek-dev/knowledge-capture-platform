import { describe, expect, it, vi } from "vitest";
import type { Capture } from "@knowledge-capture/shared";
import { saveCapture } from "./save-capture";
import { WorkerError } from "./worker";

const page = { url: "https://example.com/a", title: "Page", selection: "Selected", faviconUrl: null };
const draft = { title: "T", workspaceId: "22222222-2222-4222-8222-222222222222" };
const key = "11111111-1111-4111-8111-111111111111";
const capture = { id: "33333333-3333-4333-8333-333333333333", title: "T" } as Capture;

function api(overrides: Partial<Record<"createCapture" | "setCaptureTags", unknown>> = {}) {
  return {
    createCapture: vi.fn(async () => capture),
    setCaptureTags: vi.fn(async () => []),
    ...overrides,
  } as unknown as Parameters<typeof saveCapture>[0] & {
    createCapture: ReturnType<typeof vi.fn>;
    setCaptureTags: ReturnType<typeof vi.fn>;
  };
}

describe("saveCapture", () => {
  it("creates a capture without tags and never calls the tag endpoint", async () => {
    const worker = api();
    const result = await saveCapture(worker, { page, draft, tagIds: [], clientCaptureId: key });
    expect(result).toEqual({ status: "saved", capture });
    expect(worker.setCaptureTags).not.toHaveBeenCalled();
  });

  it("creates first, then sends the complete tag set, for one or several tags", async () => {
    const worker = api();
    const order: string[] = [];
    worker.createCapture.mockImplementation(async () => (order.push("create"), capture));
    worker.setCaptureTags.mockImplementation(async () => (order.push("tags"), []));
    await saveCapture(worker, { page, draft, tagIds: ["a", "b"], clientCaptureId: key });
    expect(order).toEqual(["create", "tags"]);
    expect(worker.setCaptureTags).toHaveBeenCalledWith(capture.id, ["a", "b"]);
  });

  it("sends the idempotency key with the capture", async () => {
    const worker = api();
    await saveCapture(worker, { page, draft, tagIds: [], clientCaptureId: key });
    expect(worker.createCapture.mock.calls[0][0]).toMatchObject({ client_capture_id: key });
  });

  it("does nothing and reports invalid when there is no selection", async () => {
    const worker = api();
    const result = await saveCapture(worker, { page: { ...page, selection: "" }, draft, tagIds: ["a"], clientCaptureId: key });
    expect(result.status).toBe("invalid");
    expect(worker.createCapture).not.toHaveBeenCalled();
    expect(worker.setCaptureTags).not.toHaveBeenCalled();
  });

  it("reports a failed creation (validation, unauthorized, network) and does not touch tags", async () => {
    for (const error of [new WorkerError("title: too long", 422), new WorkerError("expired", 401), new WorkerError("offline", 0)]) {
      const worker = api({ createCapture: vi.fn(async () => Promise.reject(error)) });
      const result = await saveCapture(worker, { page, draft, tagIds: ["a"], clientCaptureId: key });
      expect(result).toEqual({ status: "failed", error });
      expect(worker.setCaptureTags).not.toHaveBeenCalled();
    }
  });

  it("reports a tag failure with the saved capture, and a retry only repeats the tags", async () => {
    const failure = new WorkerError("Tag service unavailable", 500);
    const worker = api({ setCaptureTags: vi.fn().mockRejectedValueOnce(failure).mockResolvedValue([]) });

    const first = await saveCapture(worker, { page, draft, tagIds: ["a"], clientCaptureId: key });
    expect(first).toEqual({ status: "tags_failed", capture, error: failure });

    const retry = await saveCapture(worker, { page, draft, tagIds: ["a"], clientCaptureId: key, created: capture });
    expect(retry).toEqual({ status: "saved", capture });
    expect(worker.createCapture).toHaveBeenCalledTimes(1);
    expect(worker.setCaptureTags).toHaveBeenCalledTimes(2);
  });

  it("retries a failed save with the same idempotency key, so a lost response cannot create two captures", async () => {
    const worker = api({ createCapture: vi.fn().mockRejectedValueOnce(new WorkerError("offline", 0)).mockResolvedValue(capture) });
    await saveCapture(worker, { page, draft, tagIds: [], clientCaptureId: key });
    await saveCapture(worker, { page, draft, tagIds: [], clientCaptureId: key });
    const keys = worker.createCapture.mock.calls.map(([sent]) => (sent as { client_capture_id: string }).client_capture_id);
    expect(keys).toEqual([key, key]);
  });

  it("saves the edited text with its line breaks, not the original selection", async () => {
    const worker = api();
    await saveCapture(worker, { page: { ...page, selection: "edited\ntext ✓" }, draft, tagIds: [], clientCaptureId: key });
    expect(worker.createCapture.mock.calls[0][0]).toMatchObject({ content: "edited\ntext ✓" });
  });
});
