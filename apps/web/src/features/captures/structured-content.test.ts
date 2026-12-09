// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { parseMarkdownDocument, structureContent } from "@knowledge-capture/shared";

describe("structured content", () => {
  it("recovers semantic headings, nested lists, code and safe links from selected markup", () => {
    const markdown = structureContent("Release notes Install const value = 1;", {
      baseUrl: "https://docs.example.test/guide/",
      html: '<h2>Release notes</h2><p>Read <a href="/install">Install</a>.</p><ol><li>First<ul><li>Nested</li></ul></li></ol><pre><code>const value = 1;</code></pre><script>ignore()</script>',
    });
    expect(markdown).toContain("## Release notes");
    expect(markdown).toContain("[Install](https://docs.example.test/install)");
    expect(markdown).toContain("1. First\n  - Nested");
    expect(markdown).toContain("```\nconst value = 1;\n```");
    expect(markdown).not.toContain("ignore()");
  });

  it("keeps adjacent inline content together and respects source list numbering", () => {
    const markdown = structureContent("Text bold tail Five", {
      html: '<div>Text <strong>bold</strong> tail</div><ol start="3"><li value="5">Five</li></ol>',
    });
    expect(markdown).toBe("Text **bold** tail\n\n5. Five");
  });

  it("parses formatting into a safe document tree and rejects unsafe links", () => {
    const blocks = parseMarkdownDocument("# Intro\n\nA [safe](https://example.test) and [bad](javascript:alert(1)).\n\n- one\n  - nested\n\n```\n<unsafe>\n```");
    expect(blocks[0]).toMatchObject({ type: "heading", level: 1 });
    expect(blocks[1]).toMatchObject({ type: "paragraph" });
    expect(blocks[1].type === "paragraph" && blocks[1].content.filter((part) => part.type === "link")).toHaveLength(1);
    expect(blocks[2]).toMatchObject({ type: "list", items: [[{ type: "paragraph" }, { type: "list" }]] });
    expect(blocks[3]).toEqual({ type: "code", value: "<unsafe>" });
  });
});
