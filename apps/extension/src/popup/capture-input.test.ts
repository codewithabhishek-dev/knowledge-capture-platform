import { describe, expect, it } from "vitest";
import { buildCapture } from "./capture-input";
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH } from "./page-info";

const id = "11111111-1111-4111-8111-111111111111";
const page = {
  url: "https://example.com/a",
  title: "Original page title",
  selection: "Selected text",
  faviconUrl: "https://example.com/static/icon.png" as string | null,
};
const draft = { title: "My title", workspaceId: "22222222-2222-4222-8222-222222222222" };

describe("buildCapture", () => {
  it("maps the page to the capture API fields without inventing any", () => {
    const result = buildCapture(page, draft, id);
    expect(result).toEqual({
      capture: {
        client_capture_id: id,
        workspace_id: draft.workspaceId,
        capture_type: "selection",
        content_format: "text",
        title: "My title",
        content: "Selected text",
        source_url: "https://example.com/a",
        source_title: "Original page title",
        source_favicon_url: "https://example.com/static/icon.png",
      },
    });
  });

  it("keeps the original page title as source_title even when the user renames the capture", () => {
    const result = buildCapture(page, { ...draft, title: "Renamed" }, id);
    expect(result).toMatchObject({ capture: { title: "Renamed", source_title: "Original page title" } });
  });

  it("saves the editable structured preview as Markdown and keeps source metadata", () => {
    const result = buildCapture(page, {
      ...draft,
      content: "## API Guide\n\n- Request\n- Response",
      contentFormat: "markdown",
    }, id);
    expect(result).toMatchObject({
      capture: {
        content_format: "markdown",
        content: "## API Guide\n\n- Request\n- Response",
        source_url: page.url,
        source_title: page.title,
      },
    });
  });

  it("refuses an empty selection, never saving anything", () => {
    expect(buildCapture({ ...page, selection: "" }, draft, id)).toEqual({ error: "Select some text on the page first." });
  });

  it("validates title, workspace, length limits and the address", () => {
    expect(buildCapture(page, { ...draft, title: "  " }, id)).toHaveProperty("error");
    expect(buildCapture(page, { ...draft, title: "x".repeat(MAX_TITLE_LENGTH + 1) }, id)).toHaveProperty("error");
    expect(buildCapture(page, { ...draft, workspaceId: "" }, id)).toHaveProperty("error");
    expect(buildCapture({ ...page, selection: "x".repeat(MAX_CONTENT_LENGTH + 1) }, draft, id)).toHaveProperty("error");
    expect(buildCapture({ ...page, url: `https://example.com/${"a".repeat(2100)}` }, draft, id)).toHaveProperty("error");
  });

  it("truncates a very long page title for source_title instead of failing", () => {
    const result = buildCapture({ ...page, title: "t".repeat(900) }, draft, id);
    expect(result).toMatchObject({ capture: { source_title: "t".repeat(MAX_TITLE_LENGTH) } });
  });

  it("sends the favicon with the capture, and null when the page has none: a missing icon never blocks a save", () => {
    expect(buildCapture({ ...page, faviconUrl: null }, draft, id)).toMatchObject({ capture: { source_favicon_url: null } });
  });
});
