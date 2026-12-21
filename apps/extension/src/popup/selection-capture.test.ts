// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { selectionToContent } from "@knowledge-capture/shared";
import { buildCapture } from "./capture-input";
import { readSelectionInPage, trimSelection } from "./page-info";

// These tests use a real DOM and a real Selection: the in-page reader is exercised exactly as
// the browser runs it, and its output is fed through the same conversion the popup uses.

afterEach(() => {
  // Unstub first: a stubbed getSelection has no removeAllRanges.
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  window.getSelection()?.removeAllRanges();
});

function page(html: string) {
  document.body.innerHTML = html;
}

function select(start: Node, startOffset: number, end: Node, endOffset: number) {
  const range = document.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

function selectContents(node: Node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Selects, reads it as the page script does, and converts it as the popup does. */
function capture(): { content: string; format: string } {
  const reading = readSelectionInPage();
  return selectionToContent(trimSelection(reading.selection), { html: reading.selectionHtml, baseUrl: reading.baseUrl });
}

describe("selection capture, from page to content", () => {
  it("keeps a plain paragraph exactly, including its line breaks, as text", () => {
    page("<p id=p>First line<br>second line</p>");
    selectContents(document.getElementById("p")!);
    const result = capture();
    expect(result.content).toBe("First line\nsecond line");
  });

  it("does not turn ordinary prose into headings, lists or code", () => {
    page("<div id=d>OVERVIEW\nA wrapped line\nthat continues.\nconst x = 1;\nsee https://example.com/a</div>");
    selectContents(document.getElementById("d")!);
    const reading = readSelectionInPage();
    const result = selectionToContent(trimSelection(reading.selection));
    expect(result.format).toBe("text");
    expect(result.content).toBe(reading.selection.replace(/\r\n?/g, "\n"));
  });

  it("captures several paragraphs and headings with their structure", () => {
    page("<div id=d><h2>Title</h2><h3>Sub</h3><p>One</p><p>Two</p></div>");
    selectContents(document.getElementById("d")!);
    expect(capture().content).toBe("## Title\n\n### Sub\n\nOne\n\nTwo");
  });

  it("captures links with absolute addresses, inline code and emphasis", () => {
    page('<p id=p>See <a href="/docs/start">the guide</a> and run <code>npm i</code>, <strong>now</strong>.</p>');
    selectContents(document.getElementById("p")!);
    const { content, format } = capture();
    expect(format).toBe("markdown");
    expect(content).toBe(`See [the guide](${document.baseURI.replace(/\/[^/]*$/, "")}/docs/start) and run \`npm i\`, **now**.`);
  });

  it("captures ordered and nested unordered lists", () => {
    page("<div id=d><ol><li>One</li><li>Two<ul><li>Inner</li></ul></li></ol></div>");
    selectContents(document.getElementById("d")!);
    expect(capture().content).toBe("1. One\n2. Two\n  - Inner");
  });

  it("keeps the list when the selection covers only some items of a list", () => {
    page("<ul id=l><li id=a>A</li><li id=b>B</li><li id=c>C</li></ul>");
    select(document.getElementById("a")!, 0, document.getElementById("b")!, 1);
    expect(capture().content).toBe("- A\n- B");
  });

  it("keeps cells apart when a selection covers part of a table row", () => {
    page("<table id=t><tbody><tr><td id=a>Name</td><td id=b>Role</td><td id=c>Team</td></tr></tbody></table>");
    select(document.getElementById("a")!, 0, document.getElementById("b")!, 1);
    expect(capture().content).toBe("Name | Role");
  });

  it("captures table rows", () => {
    page("<div id=d><table><tr><th>Key</th><th>Value</th></tr><tr><td>a</td><td>1</td></tr></table></div>");
    selectContents(document.getElementById("d")!);
    expect(capture().content).toBe("Key | Value\n\na | 1");
  });

  it("keeps indentation and line breaks of code when the selection is inside a <pre>", () => {
    page("<pre id=p><code>function f() {\n  return 1;\n}</code></pre>");
    const text = document.getElementById("p")!.firstChild!.firstChild!;
    select(text, 0, text, (text.textContent ?? "").length);
    expect(capture().content).toBe("```\nfunction f() {\n  return 1;\n}\n```");
  });

  it("keeps a partial selection inside inline code as code, and inside a link as a link", () => {
    page('<p><code id=c>const answer = 42</code> and <a id=a href="https://example.com/x">linked text</a></p>');
    const code = document.getElementById("c")!.firstChild!;
    select(code, 6, code, 12);
    expect(capture().content).toBe("`answer`");
    const link = document.getElementById("a")!.firstChild!;
    select(link, 0, link, 6);
    expect(capture().content).toBe("[linked](https://example.com/x)");
  });

  it("keeps special characters, emoji and unusual spacing intact", () => {
    page("<p id=p>Café – “quotes” 🌱 日本語 &amp; &lt;tag&gt; 5 &gt; 3</p>");
    selectContents(document.getElementById("p")!);
    expect(capture().content).toBe("Café – “quotes” 🌱 日本語 & <tag> 5 > 3");
  });

  it("reads deeply nested and mixed formatting without dropping or duplicating text", () => {
    page("<div id=d><div><section><article><div><p>Deep <em>and <strong>mixed <a href='https://e.test/'>formatting</a></strong></em> text</p></div></article></section></div></div>");
    selectContents(document.getElementById("d")!);
    const { content } = capture();
    expect(content.match(/Deep/g)).toHaveLength(1);
    expect(content).toContain("[formatting](https://e.test/)");
    expect(content).toContain("text");
  });

  it("reads every range of a multi-range selection (Firefox table-cell selections)", () => {
    page("<table><tr><td id=a>One</td><td id=b>Two</td></tr></table>");
    const ranges = ["a", "b"].map((id) => {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById(id)!);
      return range;
    });
    vi.stubGlobal("getSelection", () => ({ rangeCount: 2, getRangeAt: (i: number) => ranges[i], toString: () => "One\tTwo" }));
    const reading = readSelectionInPage();
    expect(reading.selectionHtml).toContain("One");
    expect(reading.selectionHtml).toContain("Two");
  });

  it("does not render or keep scripts and event handlers from the page as content", () => {
    page('<div id=d><p>Safe</p><script>alert(1)</script><style>p{}</style><p onclick="alert(1)">Click</p></div>');
    selectContents(document.getElementById("d")!);
    const { content } = capture();
    expect(content).toBe("Safe\n\nClick");
  });

  it("drops javascript: links but keeps their text", () => {
    page('<p id=p><a href="javascript:alert(1)">trap</a></p>');
    selectContents(document.getElementById("p")!);
    expect(capture().content).toBe("trap");
  });

  it("captures the same selection identically each time", () => {
    page("<ul id=l><li>One</li><li>Two</li></ul>");
    selectContents(document.getElementById("l")!);
    expect(capture()).toEqual(capture());
  });

  it("handles a long page selection without loss", () => {
    const paragraphs = Array.from({ length: 2000 }, (_, i) => `<p>Paragraph number ${i}</p>`).join("");
    page(`<div id=d>${paragraphs}</div>`);
    selectContents(document.getElementById("d")!);
    const { content } = capture();
    expect(content.split("\n\n")).toHaveLength(2000);
    expect(content).toContain("Paragraph number 1999");
  });
});

describe("what is saved", () => {
  const info = { url: "https://example.com/a", title: "T", selection: "x", faviconUrl: null };
  const draft = { title: "t", workspaceId: "22222222-2222-4222-8222-222222222222" };
  const id = "11111111-1111-4111-8111-111111111111";

  it("saves the reviewed content as is: no second structuring pass joins lines or fences code", () => {
    const content = "OVERVIEW\nwrapped\nline\nconst a = 1;\nconst b = 2;";
    const result = buildCapture({ ...info, selection: content }, { ...draft, content, contentFormat: "text" }, id);
    expect(result).toMatchObject({ capture: { content, content_format: "text" } });
  });

  it("falls back to plain text when the popup does not say otherwise", () => {
    expect(buildCapture({ ...info, selection: "# not a heading" }, draft, id)).toMatchObject({
      capture: { content: "# not a heading", content_format: "text" },
    });
  });
});

describe("trimSelection", () => {
  it("removes surrounding blank lines and trailing spaces, but keeps multi-line indentation", () => {
    expect(trimSelection("\n\n  \n    indented();\n  more\n\n")).toBe("    indented();\n  more");
    expect(trimSelection("  one word  ")).toBe("one word");
    expect(trimSelection("   ")).toBe("");
  });
});
