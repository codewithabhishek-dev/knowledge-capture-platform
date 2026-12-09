import { describe, expect, it, vi } from "vitest";
import { createSingleFlight } from "./single-flight";

describe("createSingleFlight", () => {
  it("runs the action once for a double click made before the first finishes", async () => {
    const run = createSingleFlight();
    let release!: () => void;
    const action = vi.fn(() => new Promise<string>((resolve) => (release = () => resolve("saved"))));

    const first = run(action);
    const second = run(action); // same frame, before any re-render
    release();

    expect(await first).toBe("saved");
    expect(await second).toBeUndefined();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("allows a retry after a failure and after a success", async () => {
    const run = createSingleFlight();
    const action = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValue("ok");
    await expect(run(action)).rejects.toThrow("network");
    expect(await run(action)).toBe("ok");
    expect(await run(action)).toBe("ok");
    expect(action).toHaveBeenCalledTimes(3);
  });
});
