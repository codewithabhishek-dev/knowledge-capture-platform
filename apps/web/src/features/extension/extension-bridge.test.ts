import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExtensionMessageError, connectExtension, probeExtension } from "./extension-bridge";

const EXTENSION_ID = "a".repeat(32);
let runtime: { lastError?: { message: string }; sendMessage: ReturnType<typeof vi.fn> };

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_EXTENSION_ID", EXTENSION_ID);
  runtime = { sendMessage: vi.fn() };
  vi.stubGlobal("window", { chrome: { runtime } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("probeExtension", () => {
  it("reports each state without throwing", async () => {
    runtime.sendMessage.mockImplementationOnce((_i, _m, cb) => cb({ data: { connected: false } }));
    expect(await probeExtension()).toEqual({ status: "disconnected" });

    runtime.sendMessage.mockImplementationOnce((_i, _m, cb) => cb({ data: { connected: true, user_id: "u" } }));
    expect(await probeExtension()).toEqual({ status: "connected", userId: "u" });
  });

  it("is unreachable without chrome.runtime or with Chrome's 'receiving end' error", async () => {
    runtime.sendMessage.mockImplementationOnce((_i, _m, cb) => {
      runtime.lastError = { message: "Could not establish connection. Receiving end does not exist." };
      cb(undefined);
    });
    expect(await probeExtension()).toEqual({ status: "unreachable" });

    vi.stubGlobal("window", {});
    expect(await probeExtension()).toEqual({ status: "unreachable" });
  });

  it("treats other failures and a missing reply as errors, not as 'not installed'", async () => {
    runtime.sendMessage.mockImplementationOnce((_i, _m, cb) => cb({ error: "storage unavailable" }));
    expect(await probeExtension()).toEqual({ status: "error", message: "storage unavailable" });

    runtime.sendMessage.mockImplementationOnce((_i, _m, cb) => cb(undefined));
    expect((await probeExtension()).status).toBe("error");
  });

  it("times out when the extension never answers", async () => {
    vi.useFakeTimers();
    runtime.sendMessage.mockImplementation(() => undefined);
    const result = probeExtension();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await result).toMatchObject({ status: "error", message: expect.stringContaining("did not answer in time") });
  });
});

describe("connectExtension", () => {
  it("sends the code the backend issued for the request the extension prepared", async () => {
    const prepared = { client_id: "c", redirect_uri: "r", code_challenge: "x", state: "s".repeat(43) };
    runtime.sendMessage
      .mockImplementationOnce((_i, _m, cb) => cb({ data: prepared }))
      .mockImplementationOnce((_i, _m, cb) => cb({ data: { connected: true } }));
    const authorize = vi.fn(async () => "k".repeat(43));

    await connectExtension({ userId: "u", replace: false, authorize });

    expect(authorize).toHaveBeenCalledWith(prepared);
    expect(runtime.sendMessage.mock.calls[1][1]).toEqual({
      type: "CONNECT_ACCOUNT",
      code: "k".repeat(43),
      state: prepared.state,
    });
  });

  it("rejects with account_mismatch and never asks the backend for a code", async () => {
    runtime.sendMessage.mockImplementationOnce((_i, _m, cb) => cb({ error: "other", code: "account_mismatch" }));
    const authorize = vi.fn();

    await expect(connectExtension({ userId: "u", replace: false, authorize })).rejects.toMatchObject({
      kind: "account_mismatch",
    });
    expect(authorize).not.toHaveBeenCalled();
    expect(ExtensionMessageError).toBeDefined();
  });
});
