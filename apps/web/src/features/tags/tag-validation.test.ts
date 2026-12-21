import { describe, expect, it } from "vitest";
import { MAX_TAG_NAME_LENGTH, validateTagName } from "./tag-validation";

const tags = [{ id: "t1", name: "AI", is_favorite: false, created_at: "" }];

describe("validateTagName", () => {
  it("accepts a normal name and trims whitespace", () => {
    expect(validateTagName("  reading ")).toBeUndefined();
  });

  it("rejects empty and whitespace-only names", () => {
    expect(validateTagName("")).toBeDefined();
    expect(validateTagName("   ")).toBeDefined();
  });

  it("enforces the 100 character limit after trimming", () => {
    expect(validateTagName("a".repeat(MAX_TAG_NAME_LENGTH))).toBeUndefined();
    expect(validateTagName(`  ${"a".repeat(MAX_TAG_NAME_LENGTH)}  `)).toBeUndefined();
    expect(validateTagName("a".repeat(MAX_TAG_NAME_LENGTH + 1))).toBeDefined();
  });

  it("rejects control characters", () => {
    expect(validateTagName("two\nlines")).toBeDefined();
    expect(validateTagName("tab\there")).toBeDefined();
  });

  it("treats names as duplicates ignoring case, except for the tag being renamed", () => {
    for (const name of ["AI", "ai", "Ai", " aI "]) expect(validateTagName(name, tags)).toBeDefined();
    expect(validateTagName("ai", tags, "t1")).toBeUndefined();
  });
});
