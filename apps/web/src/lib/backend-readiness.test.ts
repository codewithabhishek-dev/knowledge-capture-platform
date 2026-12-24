import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BackendUnavailableError,
  resetBackendReadiness,
  WAKE_TIMEOUT_MS,
  waitForBackend,
} from "@/lib/backend-readiness";

const healthy = () => Promise.resolve(Response.json({ status: "ok" }));
const asleep = () => Promise.reject(new TypeError("Failed to fetch"));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  resetBackendReadiness();
  fetchMock.mockReset();
  fetchMock.mockImplementation(healthy);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("waitForBackend", () => {
  it("resolves on the first healthy answer and reuses it for a short while", async () => {
    await waitForBackend();
    await waitForBackend();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/health$/);

    await vi.advanceTimersByTimeAsync(60_000);
    await waitForBackend();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries with growing delays until the backend is up", async () => {
    fetchMock.mockImplementation(asleep);
    const onPhase = vi.fn();
    const done = waitForBackend({ onPhase });

    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fetchMock.mockImplementation(healthy);
    await vi.advanceTimersByTimeAsync(1);

    await done;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onPhase.mock.calls).toEqual([["checking"], ["waking"]]);
  });

  it.each([502, 503, 504])("treats %i as still starting", async (status) => {
    fetchMock.mockResolvedValueOnce(new Response("", { status }));
    const done = waitForBackend();
    await vi.advanceTimersByTimeAsync(1_000);
    await done;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not accept a 200 that is not the health answer", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>starting</html>"));
    const done = waitForBackend();
    await vi.advanceTimersByTimeAsync(1_000);
    await done;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports a slow answer as waking", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const onPhase = vi.fn();
    const controller = new AbortController();
    const done = expect(waitForBackend({ onPhase, signal: controller.signal })).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(onPhase).toHaveBeenLastCalledWith("waking");
    controller.abort();
    await done;
  });

  it("gives up after the overall timeout", async () => {
    fetchMock.mockImplementation(asleep);
    const done = expect(waitForBackend()).rejects.toMatchObject({ reason: "timeout" });
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS);
    await done;

    const calls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS);
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });

  it.each([
    ["offline", () => vi.stubGlobal("navigator", { onLine: false })],
    ["unavailable", () => fetchMock.mockResolvedValue(new Response("", { status: 404 }))],
  ] as const)("fails at once when %s", async (reason, arrange) => {
    arrange();
    await expect(waitForBackend()).rejects.toEqual(new BackendUnavailableError(reason));
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it("shares one series of requests between callers, and stops only when all cancel", async () => {
    fetchMock.mockImplementation(asleep);
    const first = new AbortController();
    const second = new AbortController();
    const one = expect(waitForBackend({ signal: first.signal })).rejects.toMatchObject({ name: "AbortError" });
    const two = expect(waitForBackend({ signal: second.signal })).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    first.abort();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    second.abort();
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await Promise.all([one, two]);
  });
});
