import { describe, expect, it } from "vitest";
import { captureSearchPath } from "./use-capture-search";

describe("captureSearchPath", () => {
  it("uses the existing captures endpoint with q, relevance sort and a small limit", () => {
    expect(captureSearchPath("fast api")).toBe("/captures?q=fast+api&sort=relevance&limit=8");
  });

  it("encodes special characters", () => {
    expect(captureSearchPath('a&b "c"')).toContain("q=a%26b+%22c%22");
  });
});
