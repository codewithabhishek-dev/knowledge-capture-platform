import { describe, expect, it } from "vitest";
import { buildCaptureChanges } from "./capture-changes";
import { validateCaptureForm, type CaptureFormValues } from "./capture-validation";

const valid: CaptureFormValues = {
  workspaceId: "w1",
  captureType: "page",
  title: "Title",
  content: "Body",
  sourceUrl: "https://example.com/a",
};

describe("validateCaptureForm", () => {
  it("accepts a valid web capture and a note without a URL", () => {
    expect(validateCaptureForm(valid)).toEqual({});
    expect(validateCaptureForm({ ...valid, captureType: "note", sourceUrl: "" })).toEqual({});
  });

  it("requires title, content and workspace", () => {
    const errors = validateCaptureForm({ ...valid, title: "  ", content: "", workspaceId: "" });
    expect(Object.keys(errors).sort()).toEqual(["content", "title", "workspaceId"]);
  });

  it("requires a source URL for web captures and rejects non-http URLs", () => {
    expect(validateCaptureForm({ ...valid, sourceUrl: "" }).sourceUrl).toBeDefined();
    expect(validateCaptureForm({ ...valid, sourceUrl: "ftp://x.com" }).sourceUrl).toBeDefined();
    expect(validateCaptureForm({ ...valid, captureType: "note", sourceUrl: "javascript:alert(1)" }).sourceUrl).toBeDefined();
  });

  it("enforces the backend length limits", () => {
    expect(validateCaptureForm({ ...valid, title: "a".repeat(501) }).title).toBeDefined();
    expect(validateCaptureForm({ ...valid, content: "a".repeat(1_000_001) }).content).toBeDefined();
  });
});

describe("buildCaptureChanges", () => {
  const capture = {
    id: "c", workspace_id: "w1", client_capture_id: null, capture_type: "page" as const,
    content_format: "text" as const, title: "T", content: "C", source_url: "https://a.com",
    source_domain: "a.com", source_title: "keep me", source_favicon_url: null, captured_at: "", is_favorite: false, created_at: "", updated_at: "",
  };
  const input = { workspace_id: "w1", capture_type: "page" as const, content_format: "text" as const, title: "T", content: "C", source_url: "https://a.com" };

  it("sends only changed fields and never the type or source title", () => {
    expect(buildCaptureChanges(capture, input)).toEqual({});
    expect(buildCaptureChanges(capture, { ...input, title: "New", workspace_id: "w2", capture_type: "note" })).toEqual({
      title: "New",
      workspace_id: "w2",
    });
  });
});
