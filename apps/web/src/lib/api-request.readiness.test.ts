import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: { getSession, refreshSession: vi.fn() } }),
}));

import { apiRequest } from "./api-request";
import {
  getBackendState,
  resetBackendReadiness,
  retryBackend,
  WAKE_TIMEOUT_MS,
  waitForBackend,
} from "./backend-readiness";

const session = (id = "user-a") => ({ data: { session: { access_token: `token-${id}`, user: { id } } } });
let awake = true;
const fetchMock = vi.fn<typeof fetch>();
const urls = () => fetchMock.mock.calls.map(([url]) => String(url).replace(/^.*\/api\/v1/, ""));
const healthChecks = () => urls().filter((url) => url === "/health").length;

beforeEach(() => {
  vi.useFakeTimers();
  resetBackendReadiness();
  awake = true;
  getSession.mockReset();
  getSession.mockResolvedValue(session());
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    if (!awake) throw new TypeError("Failed to fetch");
    return Response.json(String(url).endsWith("/health") ? { status: "ok" } : []);
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("apiRequest and backend readiness", () => {
  it("holds parallel requests behind one wake-up", async () => {
    awake = false;
    const all = Promise.all([apiRequest("/captures"), apiRequest("/tags"), apiRequest("/workspaces")]);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(urls().every((url) => url === "/health")).toBe(true);
    expect(healthChecks()).toBe(3);
    expect(getBackendState().status).toBe("waking");

    awake = true;
    await vi.advanceTimersByTimeAsync(4_000);
    await all;
    expect(healthChecks()).toBe(4);
    expect(urls().slice(4).sort()).toEqual(["/captures", "/tags", "/workspaces"]);
    expect(getBackendState().status).toBe("ok");
  });

  it("checks once, then not again while requests keep the backend awake", async () => {
    await apiRequest("/tags");
    for (let i = 0; i < 4; i += 1) {
      await vi.advanceTimersByTimeAsync(9 * 60_000);
      await apiRequest("/tags");
    }
    expect(healthChecks()).toBe(1);
  });

  it("checks again after an idle period and after a failed request", async () => {
    await apiRequest("/tags");
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    await apiRequest("/tags");
    expect(healthChecks()).toBe(2);

    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 503 });
    await vi.advanceTimersByTimeAsync(60_000);
    await apiRequest("/tags");
    expect(healthChecks()).toBe(3);
  });

  it("reuses the check the sign-in screen just made", async () => {
    await waitForBackend();
    await apiRequest("/tags");
    expect(healthChecks()).toBe(1);
  });

  it("stops after a failed wake-up until the user retries", async () => {
    awake = false;
    const first = expect(apiRequest("/tags")).rejects.toMatchObject({
      status: 0,
      message: expect.stringContaining("taking longer"),
    });
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS);
    await first;
    expect(getBackendState().status).toBe("unavailable");

    const sent = fetchMock.mock.calls.length;
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 0 });
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS);
    expect(fetchMock).toHaveBeenCalledTimes(sent);

    awake = true;
    await retryBackend();
    await expect(apiRequest("/tags")).resolves.toEqual([]);
    expect(getBackendState().status).toBe("ok");
  });

  it("recovers by itself after being offline", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 0 });
    vi.stubGlobal("navigator", { onLine: true });
    await expect(apiRequest("/tags")).resolves.toEqual([]);
  });

  it("does not wake the backend for a signed-out caller", async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("drops a queued request when the account changed during the wake-up", async () => {
    getSession.mockResolvedValueOnce(session("user-a")).mockResolvedValue(session("user-b"));
    await expect(apiRequest("/tags", { method: "POST", body: {} })).rejects.toMatchObject({ status: 401 });
    expect(urls()).toEqual(["/health"]);
  });
});
