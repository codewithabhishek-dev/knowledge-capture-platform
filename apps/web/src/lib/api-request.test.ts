import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: { getSession } }),
}));

import { ApiError, apiRequest } from "./api-request";

describe("apiRequest", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
  });

  it("sends the bearer token and returns parsed JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ id: "1" }])));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiRequest("/tags")).resolves.toEqual([{ id: "1" }]);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
  });

  it("surfaces the HTTP status and backend detail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "Duplicate" }), { status: 409 })),
    );
    await expect(apiRequest("/workspaces", { method: "POST", body: {} })).rejects.toMatchObject({
      status: 409,
      message: "Duplicate",
    });
  });

  it("fails without a session and on network errors", async () => {
    getSession.mockResolvedValueOnce({ data: { session: null } });
    await expect(apiRequest("/tags")).rejects.toBeInstanceOf(ApiError);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 0 });
  });

  it("sends an abort signal and reports a timed-out request as a retryable error", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiRequest("/workspaces")).rejects.toMatchObject({
      status: 0,
      message: "The server took too long to respond. Please try again.",
    });
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("reports a stuck session read as a retryable error", async () => {
    vi.useFakeTimers();
    getSession.mockReturnValue(new Promise(() => {}));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const assertion = expect(apiRequest("/tags")).rejects.toMatchObject({ status: 0 });
    await vi.advanceTimersByTimeAsync(8_000);
    await assertion;
    expect(fetchMock).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("turns a 422 detail array into a readable message", async () => {
    const detail = [{ loc: ["body", "title"], msg: "Value error, title is too long" }];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail }), { status: 422 })));
    await expect(apiRequest("/captures")).rejects.toMatchObject({ status: 422, message: "title: title is too long" });
  });

  it("explains an expired session on 401 and returns undefined for 204", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ detail: "Missing or invalid access token" }), { status: 401 })),
    );
    await expect(apiRequest("/captures")).rejects.toMatchObject({ status: 401, message: expect.stringContaining("expired") });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiRequest("/captures/1", { method: "DELETE" })).resolves.toBeUndefined();
  });
});
