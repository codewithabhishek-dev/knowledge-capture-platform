import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getValidAccessToken = vi.hoisted(() => vi.fn());
vi.mock("./auth", () => ({
  getValidAccessToken,
  apiUrl: (path: string) => `http://api.test/api/v1${path}`,
}));

import { apiRequest, ExtensionApiError } from "./api";

function response(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, headers: new Headers(), json: async () => body } as Response;
}

beforeEach(() => {
  getValidAccessToken.mockReset();
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("extension apiRequest", () => {
  it("sends the bearer token and JSON body", async () => {
    getValidAccessToken.mockResolvedValue("tok");
    vi.mocked(fetch).mockResolvedValue(response({ ok: 1 }));
    await apiRequest("/captures", { method: "POST", body: { a: 1 } });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("http://api.test/api/v1/captures");
    expect(init).toMatchObject({ method: "POST", body: '{"a":1}', headers: { Authorization: "Bearer tok", "Content-Type": "application/json" } });
  });

  it("refreshes once after a 401 and repeats the call with the new token", async () => {
    getValidAccessToken.mockResolvedValueOnce("old").mockResolvedValueOnce("new");
    vi.mocked(fetch).mockResolvedValueOnce(response({}, 401)).mockResolvedValueOnce(response([1]));
    expect(await apiRequest("/tags")).toEqual([1]);
    expect(getValidAccessToken).toHaveBeenLastCalledWith(true);
    expect(vi.mocked(fetch).mock.calls[1][1]?.headers).toMatchObject({ Authorization: "Bearer new" });
  });

  it("treats a second 401 (revoked session) as an error and does not loop", async () => {
    getValidAccessToken.mockResolvedValue("tok");
    vi.mocked(fetch).mockResolvedValue(response({ detail: "x" }, 401));
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reports not connected without calling the API when there is no valid session", async () => {
    getValidAccessToken.mockResolvedValue(null);
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 401, message: "Connect your account to continue." });
    expect(fetch).not.toHaveBeenCalled();
    getValidAccessToken.mockResolvedValueOnce("old").mockResolvedValueOnce(null);
    vi.mocked(fetch).mockResolvedValue(response({}, 401));
    await expect(apiRequest("/tags")).rejects.toMatchObject({ status: 401 });
  });

  it("formats backend validation and conflict errors", async () => {
    getValidAccessToken.mockResolvedValue("tok");
    vi.mocked(fetch).mockResolvedValueOnce(
      response({ detail: [{ loc: ["body", "title"], msg: "Value error, too short" }] }, 422),
    );
    await expect(apiRequest("/captures")).rejects.toMatchObject({ status: 422, message: "title: too short" });
    vi.mocked(fetch).mockResolvedValueOnce(response({ detail: "Workspace not found" }, 404));
    await expect(apiRequest("/captures")).rejects.toMatchObject({ status: 404, message: "Workspace not found" });
  });

  it("shows how long to wait on a rate limit and keeps the session", async () => {
    getValidAccessToken.mockResolvedValue("token-1");
    const limited = { ...response({ detail: "x" }, 429), headers: new Headers({ "Retry-After": "7" }) };
    vi.mocked(fetch).mockResolvedValueOnce(limited as Response);
    await expect(apiRequest("/captures")).rejects.toMatchObject({ status: 429, message: expect.stringContaining("7 seconds") });
    expect(getValidAccessToken).toHaveBeenCalledTimes(1);
  });

  it("maps network failures to status 0", async () => {
    getValidAccessToken.mockResolvedValue("tok");
    vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));
    const error = await apiRequest("/tags").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ExtensionApiError);
    expect(error).toMatchObject({ status: 0 });
  });
});
