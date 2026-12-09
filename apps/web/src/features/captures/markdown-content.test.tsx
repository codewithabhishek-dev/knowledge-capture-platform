// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MarkdownContent } from "./markdown-content";

afterEach(cleanup);

describe("MarkdownContent", () => {
  it("renders headings, nested lists, code and clickable safe links", () => {
    render(<MarkdownContent content={'# Guide\n\nRead [the docs](https://docs.example.test).\n\n- First\n  - Nested\n\n```ts\nconst x = 1;\n```'} />);
    expect(screen.getByRole("heading", { level: 1, name: "Guide" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "the docs" }).getAttribute("href")).toBe("https://docs.example.test/");
    expect(screen.getByText("Nested")).toBeTruthy();
    expect(screen.getByText("const x = 1;")).toBeTruthy();
  });

  it("renders HTML-like Markdown text as text rather than interpreting it", () => {
    const { container } = render(<MarkdownContent content={'<img src=x onerror="alert(1)">'} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
  });
});
