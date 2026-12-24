import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
const refreshSession = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: { getSession, refreshSession } }),
}));

import { ApiError, apiRequest } from "./api-request";
import { noteBackendResponse, resetBackendReadiness } from "./backend-readiness";

describe("apiRequest", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // These tests are about single requests, so the backend is already known to be awake.
    resetBackendReadiness();
    noteBackendResponse();
    getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
    refreshSession.mockResolvedValue({ data: { session: null }, error: { message: "no session" } });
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

  describe("on a 401", () => {
    const unauthorized = () => new Response(JSON.stringify({ detail: "Missing or invalid access token" }), { status: 401 });

    it("refreshes the session once and retries with the new token", async () => {
      refreshSession.mockResolvedValue({ data: { session: { access_token: "fresh" } }, error: null });
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "1" }])));
      vi.stubGlobal("fetch", fetchMock);

      await expect(apiRequest("/tags")).resolves.toEqual([{ id: "1" }]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
      expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer fresh");
      expect(refreshSession).toHaveBeenCalledTimes(1);
    });

    it("resends the same body on the retry", async () => {
      refreshSession.mockResolvedValue({ data: { session: { access_token: "fresh" } }, error: null });
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(new Response(JSON.stringify({ id: "9" }), { status: 201 }));
      vi.stubGlobal("fetch", fetchMock);
      await apiRequest("/tags", { method: "POST", body: { name: "x" } });
      expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ name: "x" }));
    });

    it("shows the expired-session error when the retry is refused too", async () => {
      refreshSession.mockResolvedValue({ data: { session: { access_token: "fresh" } }, error: null });
      const fetchMock = vi.fn().mockImplementation(async () => unauthorized());
      vi.stubGlobal("fetch", fetchMock);
      await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 401, message: expect.stringContaining("expired") });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([
      ["the refresh fails", () => refreshSession.mockResolvedValue({ data: { session: null }, error: { message: "x" } })],
      ["the refresh throws", () => refreshSession.mockRejectedValue(new Error("offline"))],
      ["the refresh returns the same token", () => refreshSession.mockResolvedValue({ data: { session: { access_token: "tok" } }, error: null })],
    ])("does not retry when %s", async (_name, arrange) => {
      arrange();
      const fetchMock = vi.fn().mockImplementation(async () => unauthorized());
      vi.stubGlobal("fetch", fetchMock);
      await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 401 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("uses a token another caller already refreshed, without rotating again", async () => {
      // The session already holds a newer token than the one the backend refused.
      getSession
        .mockResolvedValueOnce({ data: { session: { access_token: "tok" } } })
        .mockResolvedValueOnce({ data: { session: { access_token: "newer" } } });
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(unauthorized())
        .mockResolvedValueOnce(new Response(JSON.stringify([])));
      vi.stubGlobal("fetch", fetchMock);

      await apiRequest("/tags");
      expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer newer");
      expect(refreshSession).not.toHaveBeenCalled();
    });

    it("shares one refresh between parallel requests that are all refused", async () => {
      let release: (value: unknown) => void = () => {};
      refreshSession.mockReturnValue(new Promise((resolve) => (release = resolve)));
      const fetchMock = vi.fn().mockImplementation(async (_url: string, init: { headers: { Authorization: string } }) =>
        init.headers.Authorization === "Bearer fresh" ? new Response(JSON.stringify([])) : unauthorized(),
      );
      vi.stubGlobal("fetch", fetchMock);

      const calls = Promise.all([apiRequest("/tags"), apiRequest("/workspaces"), apiRequest("/captures")]);
      await vi.waitFor(() => expect(refreshSession).toHaveBeenCalledTimes(1));
      release({ data: { session: { access_token: "fresh" } }, error: null });
      await expect(calls).resolves.toHaveLength(3);
      expect(refreshSession).toHaveBeenCalledTimes(1);
    });

    it("never refreshes for other errors", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 403 })));
      await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 403 });
      expect(refreshSession).not.toHaveBeenCalled();
    });
  });
});
