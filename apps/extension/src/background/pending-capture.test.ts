import { beforeEach, describe, expect, it, vi } from "vitest";
import { discardPendingCapture, readPendingCapture, stashPendingCapture } from "./pending-capture";

let data: Record<string, unknown>;
beforeEach(() => {
  data = {};
  vi.stubGlobal("chrome", {
    storage: {
      session: {
        set: vi.fn(async (v: Record<string, unknown>) => void Object.assign(data, v)),
        get: vi.fn(async (k: string) => ({ [k]: data[k] })),
        remove: vi.fn(async (k: string) => void delete data[k]),
      },
    },
  });
});

const page = { url: "https://example.com/", title: "T", selection: "a\nb ✓", faviconUrl: "https://example.com/icon.png" };

describe("pending capture hand-off", () => {
  it("round-trips the page with line breaks and Unicode intact", async () => {
    const id = await stashPendingCapture(page);
    expect(await readPendingCapture(id)).toEqual(page);
  });

  it("gives each stash its own id", async () => {
    expect(await stashPendingCapture(page)).not.toBe(await stashPendingCapture(page));
  });

  it("returns null for an unknown, discarded or malformed entry", async () => {
    expect(await readPendingCapture("missing")).toBeNull();
    const id = await stashPendingCapture(page);
    await discardPendingCapture(id);
    expect(await readPendingCapture(id)).toBeNull();
    data["pendingCapture:bad"] = { url: 1 };
    expect(await readPendingCapture("bad")).toBeNull();
  });
});
