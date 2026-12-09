import { describe, expect, it } from "vitest";
import { hasMarkdownStructure, structureContent } from "./content-structure";

describe("structureContent", () => {
  it("joins wrapped lines and keeps paragraph boundaries", () => {
    expect(structureContent("A readable first paragraph\nthat wrapped across lines.\n\nA second paragraph."))
      .toBe("A readable first paragraph that wrapped across lines.\n\nA second paragraph.");
  });

  it("recognizes explicit, setext, and clear all-caps headings without promoting short lines", () => {
    expect(structureContent("OVERVIEW\n\nA body paragraph.\n\nInstallation\n---\nNext steps."))
      .toBe("## OVERVIEW\n\nA body paragraph.\n\n## Installation\n\nNext steps.");
    expect(structureContent("A short line\nfollowed by its sentence."))
      .toBe("A short line followed by its sentence.");
  });

  it("normalizes bullets, numbered lists and nesting while preserving all entries", () => {
    const result = structureContent("Topics:\n- First item\n  - Nested item\n    - Third level\n1) Another item\n2) Final item");
    expect(result).toContain("- First item\n  - Nested item\n    - Third level");
    expect(result).toContain("1. Another item\n2. Final item");
    expect(result).toContain("Topics:");
  });

  it("keeps fenced and identifiable code blocks intact", () => {
    const fenced = "Example:\n```ts\nconst value = 1;\nconsole.log(value);\n```";
    expect(structureContent(fenced)).toBe(fenced.replace("Example:\n```", "Example:\n\n```"));
    expect(structureContent("const value = 1;\nconsole.log(value);"))
      .toBe("```\nconst value = 1;\nconsole.log(value);\n```");
  });

  it("normalizes irregular whitespace, links URLs and retains Unicode", () => {
    const result = structureContent("  Café notes​\nwith émoji 🌱\n\nRead https://example.com/guide?q=one.");
    expect(result).toContain("Café notes with émoji 🌱");
    expect(result).toContain("[https://example.com/guide?q=one](https://example.com/guide?q=one).");
  });

  it("handles empty and very short selections", () => {
    expect(structureContent("")).toBe("");
    expect(structureContent("x")).toBe("x");
    expect(hasMarkdownStructure("x")).toBe(false);
  });
});
