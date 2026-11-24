import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ApiClient", () => {
  it("uses the configured base URL and returns a successful JSON response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), {
        headers: { "Content-Type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = new ApiClient("https://api.example.test/v1");

    await expect(client.get<{ status: string }>("/health")).resolves.toEqual({
      data: { status: "ok" },
      error: null,
      success: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/v1/health",
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      }
    );
  });
});
