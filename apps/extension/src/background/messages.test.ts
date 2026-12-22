import { describe, expect, it } from "vitest";
import { parseNewCapture, parseTagSet } from "./messages";

const uuid = "11111111-1111-4111-8111-111111111111";
const valid = {
  client_capture_id: uuid,
  workspace_id: uuid,
  capture_type: "selection",
  content_format: "text",
  title: "T",
  content: "C",
  source_url: "https://example.com/",
  source_title: null,
  source_favicon_url: null,
};

describe("popup messages", () => {
  it("accepts a well-formed capture and drops unknown fields", () => {
    expect(parseNewCapture({ ...valid, user_id: "x" })).toEqual(valid);
  });

  it("keeps a safe favicon and drops an unsafe or malformed one instead of failing the capture", () => {
    expect(parseNewCapture({ ...valid, source_favicon_url: "https://example.com/i.png" }).source_favicon_url).toBe("https://example.com/i.png");
    for (const bad of ["javascript:alert(1)", "data:image/png;base64,AAAA", "/relative.ico", "", 5, undefined]) {
      expect(parseNewCapture({ ...valid, source_favicon_url: bad }).source_favicon_url).toBeNull();
    }
  });

  it("accepts markdown content, which the popup sends for structured selections", () => {
    expect(parseNewCapture({ ...valid, content_format: "markdown" }).content_format).toBe("markdown");
    expect(() => parseNewCapture({ ...valid, content_format: "html" })).toThrow();
  });

  it("names the invalid field, never its value", () => {
    expect(() => parseNewCapture({ ...valid, content_format: "html" })).toThrow("(content_format)");
    expect(() => parseNewCapture({ ...valid, workspace_id: "secret-value" })).toThrow(/\(workspace_id\)/);
    expect(() => parseNewCapture({ ...valid, workspace_id: "secret-value" })).not.toThrow(/secret-value/);
  });

  it("rejects malformed captures", () => {
    for (const bad of [null, {}, { ...valid, workspace_id: "nope" }, { ...valid, capture_type: "note" }, { ...valid, content: 5 }, { ...valid, source_url: undefined }]) {
      expect(() => parseNewCapture(bad)).toThrow();
    }
  });

  it("validates the tag set, including an empty set", () => {
    expect(parseTagSet({ captureId: uuid, tagIds: [] })).toEqual({ captureId: uuid, tagIds: [] });
    expect(() => parseTagSet({ captureId: uuid, tagIds: ["x"] })).toThrow();
    expect(() => parseTagSet({ captureId: "x", tagIds: [] })).toThrow();
    expect(() => parseTagSet({ captureId: uuid })).toThrow();
  });
});
