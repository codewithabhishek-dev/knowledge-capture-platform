export interface StructureContentOptions {
  /** Selected range markup, when available. It is parsed as data and never rendered as HTML. */
  html?: string;
  /** Base address used to resolve relative links in selected markup. */
  baseUrl?: string;
}

const IGNORED_HTML_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "IFRAME", "BUTTON", "NAV"]);
const BLOCK_TAGS = new Set(["ADDRESS", "ARTICLE", "ASIDE", "DIV", "DL", "DT", "DD", "FIGCAPTION", "FIGURE", "FOOTER", "FORM", "HEADER", "LI", "MAIN", "SECTION", "TABLE", "TBODY", "TFOOT", "THEAD"]);

export interface SelectedContent {
  content: string;
  format: "text" | "markdown";
}

/**
 * Turns a selection taken from a web page into capture content without guessing. Markup that
 * the browser reported is converted structurally (what the user selected is what is kept);
 * without markup the text is kept exactly, normalizing only line endings. None of the
 * manual-entry heuristics of `structureContent` (all-caps headings, joining wrapped lines,
 * guessing code, linkifying) are applied: they would rewrite what the user actually selected.
 */
export function selectionToContent(text: string, options: StructureContentOptions = {}): SelectedContent {
  if (options.html && typeof DOMParser !== "undefined") {
    const converted = htmlToMarkdown(options.html, options.baseUrl);
    if (converted.trim()) return { content: converted, format: "markdown" };
  }
  return { content: text.replace(/\r\n?/g, "\n"), format: "text" };
}

/**
 * Turns selected or manually entered content into readable Markdown. Rules are intentionally
 * conservative: only semantic HTML, explicit Markdown, clear list syntax, and all-caps headings
 * create structure. The caller keeps the original text available for reset/review.
 */
export function structureContent(content: string, options: StructureContentOptions = {}): string {
  if (options.html && typeof DOMParser !== "undefined") {
    const converted = htmlToMarkdown(options.html, options.baseUrl);
    if (converted.trim()) return converted;
  }
  return structurePlainText(content);
}

function htmlToMarkdown(html: string, baseUrl?: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");

  function inline(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (!(node instanceof Element) || IGNORED_HTML_TAGS.has(node.tagName)) return "";
    const tag = node.tagName;
    if (tag === "BR") return "\n";
    if (tag === "IMG") return node.getAttribute("alt")?.trim() ?? "";
    const children = Array.from(node.childNodes, inline).join("");
    const text = children.replace(/[\t\u00a0 ]+/g, " ");
    if (tag === "A") {
      const href = safeLink(node.getAttribute("href"), baseUrl);
      const label = text.trim();
      return href && label ? `[${label.replace(/[\[\]]/g, "\\$&")}](${href})` : text;
    }
    if (tag === "CODE" && !node.parentElement?.closest("pre")) return inlineCode(text);
    if (["STRONG", "B"].includes(tag) && text.trim()) return `**${text.trim()}**`;
    if (["EM", "I"].includes(tag) && text.trim()) return `*${text.trim()}*`;
    if (["DEL", "S", "STRIKE"].includes(tag) && text.trim()) return `~~${text.trim()}~~`;
    return text;
  }

  function blocks(node: Node): string[] {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = (node.textContent ?? "").replace(/[\t\u00a0 ]+/g, " ").trim();
      return value ? [value] : [];
    }
    if (!(node instanceof Element) || IGNORED_HTML_TAGS.has(node.tagName)) return [];
    const tag = node.tagName;
    if (/^H[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      return [`${"#".repeat(level)} ${inline(node).trim()}`];
    }
    if (tag === "PRE") {
      const code = node.textContent?.replace(/\r\n?/g, "\n").trimEnd() ?? "";
      return code ? [fencedCode(code)] : [];
    }
    if (tag === "UL" || tag === "OL") return [renderList(node, tag === "OL", 0)];
    if (tag === "BLOCKQUOTE") {
      const value = renderContainer(node).join("\n\n");
      return value ? [value.split("\n").map((line) => `> ${line}`).join("\n")] : [];
    }
    if (tag === "P") {
      const value = inline(node).trim();
      return value ? [value] : [];
    }
    if (tag === "TR") {
      const cells = Array.from(node.children).filter((child) => ["TD", "TH"].includes(child.tagName));
      const value = cells.map((cell) => inline(cell).trim()).filter(Boolean).join(" | ");
      return value ? [value] : [];
    }
    if (BLOCK_TAGS.has(tag)) {
      return renderContainer(node);
    }
    const value = inline(node).trim();
    return value ? [value] : [];
  }

  function renderList(list: Element, ordered: boolean, depth: number): string {
    const items = Array.from(list.children).filter((child) => child.tagName === "LI");
    const firstNumber = ordered ? Math.max(1, Number(list.getAttribute("start")) || 1) : 1;
    return items.map((item, index) => {
      const itemNodes = Array.from(item.childNodes);
      const nested = itemNodes.filter((child) => child instanceof Element && ["UL", "OL"].includes(child.tagName));
      const primary = itemNodes.filter((child) => !nested.includes(child)).map((child) => {
        if (child instanceof Element && BLOCK_TAGS.has(child.tagName)) return inline(child);
        return inline(child);
      }).join("").replace(/[\t\u00a0 ]+/g, " ").trim();
      const marker = ordered ? `${Number(item.getAttribute("value")) || firstNumber + index}.` : "-";
      const prefix = `${"  ".repeat(depth)}${marker} ${primary}`.trimEnd();
      const children = nested.map((child) => renderList(child as Element, child.nodeName === "OL", depth + 1)).filter(Boolean);
      return [prefix, ...children].join("\n");
    }).join("\n");
  }

  function renderContainer(container: Element): string[] {
    const output: string[] = [];
    let inlineContent = "";
    const flush = () => {
      const value = inlineContent.trim();
      if (value) output.push(value);
      inlineContent = "";
    };
    for (const child of Array.from(container.childNodes)) {
      const tag = child instanceof Element ? child.tagName : "";
      const semanticBlock = /^H[1-6]$/.test(tag) || ["BLOCKQUOTE", "LI", "OL", "P", "PRE", "TR", "UL"].includes(tag) || BLOCK_TAGS.has(tag);
      if (semanticBlock) {
        flush();
        output.push(...blocks(child));
      } else {
        inlineContent += inline(child);
      }
    }
    flush();
    return output.filter(Boolean);
  }

  return renderContainer(doc.body)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function structurePlainText(content: string): string {
  const normalized = content
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b\ufeff]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[\u2028\u2029]/g, "\n")
    .replace(/\t/g, "  ");
  const lines = normalized.split("\n").map((line) => line.replace(/[ ]+$/g, ""));
  const paragraphs: string[] = [];

  for (let index = 0; index < lines.length;) {
    while (index < lines.length && !lines[index].trim()) index++;
    if (index >= lines.length) break;

    const line = lines[index].trim();
    const setext = lines[index + 1]?.trim().match(/^(=+|-{3,})$/);
    if (setext && line.length <= 120) {
      paragraphs.push(`${setext[1][0] === "=" ? "#" : "##"} ${line}`);
      index += 2;
      continue;
    }
    if (/^#{1,6}\s+\S/.test(line)) {
      paragraphs.push(line);
      index++;
      continue;
    }
    if (isClearHeading(line) && lines.slice(index + 1).some((candidate) => candidate.trim())) {
      paragraphs.push(`## ${line}`);
      index++;
      continue;
    }
    if (/^\s*```/.test(lines[index])) {
      const code = [lines[index++]];
      while (index < lines.length && !/^\s*```/.test(lines[index])) code.push(lines[index++]);
      if (index < lines.length) code.push(lines[index++]);
      paragraphs.push(code.join("\n").trim());
      continue;
    }

    const codeLines = collectCodeLines(lines, index);
    if (codeLines && codeLines.lines.length >= 2) {
      paragraphs.push(fencedCode(codeLines.lines.join("\n").replace(/^ {0,4}/gm, "")));
      index = codeLines.next;
      continue;
    }

    const listLine = /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(lines[index]);
    if (listLine) {
      const list: string[] = [];
      while (index < lines.length && (/^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(lines[index]) || (!lines[index].trim() && /^\s+\S/.test(lines[index + 1] ?? "")))) {
        const current = lines[index];
        if (!current.trim()) {
          list.push("");
        } else {
          list.push(current.replace(/^\s*(?:([-*+])\s+|(\d+)[.)]\s+)/, (_match, bullet: string | undefined, number: string | undefined) => `${"  ".repeat(Math.floor((current.length - current.trimStart().length) / 2))}${bullet ? "-" : `${number}.`} `).trimEnd());
        }
        index++;
      }
      paragraphs.push(list.join("\n").replace(/\n{2,}/g, "\n"));
      continue;
    }

    const group = [lines[index++].trim()];
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) group.push(lines[index++].trim());
    paragraphs.push(linkify(group.join(" ")));
  }
  return paragraphs.join("\n\n").trim();
}

function isBlockStart(line: string): boolean {
  const trimmed = line.trim();
  return /^#{1,6}\s+\S/.test(trimmed) || /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line) || /^\s*```/.test(line) || isClearHeading(trimmed);
}

function collectCodeLines(lines: string[], start: number): { lines: string[]; next: number } | null {
  const startsIndented = /^ {4,}(?![-*+]\s|\d+[.)]\s)\S/.test(lines[start]);
  const looksLikeCode = (line: string) =>
    /^(?:const|let|var|function|class|import|export|return|if|for|while|def|async|await|public|private)\b/.test(line.trim()) ||
    /(?:=>|\{\s*$|^\s*\}|;\s*$|\w+\s*\([^)]*\)\s*\{?\s*$)/.test(line.trim());
  if (!startsIndented && !looksLikeCode(lines[start])) return null;
  const code: string[] = [];
  let index = start;
  while (index < lines.length && lines[index].trim() && (startsIndented ? /^ {4,}(?![-*+]\s|\d+[.)]\s)\S/.test(lines[index]) : looksLikeCode(lines[index]))) {
    code.push(lines[index]);
    index++;
  }
  return code.length >= 2 ? { lines: code, next: index } : null;
}

function isClearHeading(line: string): boolean {
  return line.length >= 4 && line.length <= 80 && /[A-Z]/.test(line) && !/[a-z]/.test(line) && /^[A-Z0-9][A-Z0-9\s:–—-]*$/.test(line);
}

function safeLink(value: string | null, baseUrl?: string): string | null {
  if (!value) return null;
  try {
    const url = baseUrl ? new URL(value, baseUrl) : new URL(value);
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function inlineCode(value: string): string {
  const ticks = "`".repeat(Math.max(1, ...Array.from(value.matchAll(/`+/g), (match) => match[0].length + 1)));
  return `${ticks}${value.includes("`") ? ` ${value} ` : value}${ticks}`;
}

function fencedCode(value: string): string {
  const fence = "`".repeat(Math.max(3, ...Array.from(value.matchAll(/`+/g), (match) => match[0].length + 1)));
  return `${fence}\n${value}\n${fence}`;
}

function linkify(text: string): string {
  if (text.includes("](")) return text;
  return text.replace(/https?:\/\/[^\s<>()[\]{}"']+/g, (url) => {
    const trimmed = url.replace(/[.,!?;:]+$/g, "");
    const trailing = url.slice(trimmed.length);
    return `[${trimmed}](${trimmed})${trailing}`;
  });
}

/** Returns whether automatic structuring produced Markdown-specific syntax. */
export function hasMarkdownStructure(content: string): boolean {
  return /^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```)|\[[^\]]+\]\((?:https?:|mailto:)|\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`/.test(content);
}
