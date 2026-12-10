export type MarkdownInline =
  | { type: "text"; value: string }
  | { type: "strong" | "emphasis" | "strike" | "code"; value: string }
  | { type: "link"; value: string; href: string };

export type MarkdownBlock =
  | { type: "heading"; level: number; content: MarkdownInline[] }
  | { type: "paragraph"; content: MarkdownInline[] }
  | { type: "code"; value: string }
  | { type: "quote"; content: MarkdownBlock[] }
  | { type: "list"; ordered: boolean; items: MarkdownBlock[][] };

const LIST_MARKER = /^(\s*)(?:([-*+])\s+|(\d+)[.)]\s+)(.*)$/;

/** Parses the Markdown subset written by content-structure.ts without ever interpreting HTML. */
export function parseMarkdownDocument(markdown: string): MarkdownBlock[] {
  return parseBlocks(markdown.replace(/\r\n?/g, "\n").split("\n"), 0).blocks;
}

export function markdownToPlainText(markdown: string): string {
  function inline(content: MarkdownInline[]): string {
    return content.map((part) => part.value).join("");
  }
  function blocksText(blocks: MarkdownBlock[]): string[] {
    return blocks.map((block) => {
      if (block.type === "heading" || block.type === "paragraph") return inline(block.content);
      if (block.type === "code") return block.value;
      if (block.type === "quote") return blocksText(block.content).join(" ");
      return block.items.map((item) => blocksText(item).join(" ")).filter(Boolean).join(" ");
    }).filter(Boolean);
  }
  return blocksText(parseMarkdownDocument(markdown)).join(" ").replace(/\s+/g, " ").trim();
}

function parseBlocks(lines: string[], start: number): { blocks: MarkdownBlock[]; next: number } {
  const blocks: MarkdownBlock[] = [];
  let index = start;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index++;
      continue;
    }
    const fence = line.trim().match(/^(`{3,}|~{3,})/);
    if (fence) {
      const value: string[] = [];
      index++;
      while (index < lines.length && !lines[index].trim().startsWith(fence[1])) value.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push({ type: "code", value: value.join("\n") });
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, content: parseInline(heading[2]) });
      index++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quoted: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index])) quoted.push(lines[index++].replace(/^\s*> ?/, ""));
      blocks.push({ type: "quote", content: parseBlocks(quoted, 0).blocks });
      continue;
    }
    if (LIST_MARKER.test(line)) {
      const parsed = parseList(lines, index);
      blocks.push(parsed.block);
      index = parsed.next;
      continue;
    }

    const paragraph = [line.trim()];
    index++;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) paragraph.push(lines[index++].trim());
    blocks.push({ type: "paragraph", content: parseInline(paragraph.join(" ")) });
  }
  return { blocks, next: index };
}

function parseList(lines: string[], start: number): { block: MarkdownBlock; next: number } {
  const first = lines[start].match(LIST_MARKER)!;
  const baseIndent = first[1].length;
  const ordered = Boolean(first[3]);
  const items: MarkdownBlock[][] = [];
  let index = start;
  while (index < lines.length) {
    const marker = lines[index].match(LIST_MARKER);
    if (!marker || marker[1].length !== baseIndent || Boolean(marker[3]) !== ordered) break;
    const itemLines = [marker[4]];
    index++;
    while (index < lines.length) {
      if (!lines[index].trim()) {
        if (index + 1 < lines.length && (LIST_MARKER.test(lines[index + 1]) || /^\s+\S/.test(lines[index + 1]))) {
          itemLines.push("");
          index++;
          continue;
        }
        break;
      }
      const nextMarker = lines[index].match(LIST_MARKER);
      const indent = lines[index].length - lines[index].trimStart().length;
      if (indent <= baseIndent && nextMarker) break;
      if (indent <= baseIndent) break;
      itemLines.push(lines[index].slice(Math.min(indent, baseIndent + 2)));
      index++;
    }
    items.push(parseBlocks(itemLines, 0).blocks);
  }
  return { block: { type: "list", ordered, items }, next: index };
}

function isBlockStart(line: string): boolean {
  return /^\s{0,3}#{1,6}\s+/.test(line) || /^\s*>/.test(line) || LIST_MARKER.test(line) || /^\s*(`{3,}|~{3,})/.test(line);
}

function parseInline(text: string): MarkdownInline[] {
  const output: MarkdownInline[] = [];
  const token = /\[([^\]]+)\]\(([^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*]+)\*/g;
  let offset = 0;
  for (const match of text.matchAll(token)) {
    const index = match.index ?? 0;
    if (index > offset) output.push({ type: "text", value: text.slice(offset, index) });
    if (match[1] && match[2]) {
      const href = safeHref(match[2]);
      output.push(href ? { type: "link", value: match[1], href } : { type: "text", value: match[1] });
    } else if (match[3]) output.push({ type: "code", value: match[3] });
    else if (match[4]) output.push({ type: "strong", value: match[4] });
    else if (match[5]) output.push({ type: "strike", value: match[5] });
    else if (match[6]) output.push({ type: "emphasis", value: match[6] });
    offset = index + match[0].length;
  }
  if (offset < text.length) output.push({ type: "text", value: text.slice(offset) });
  return output;
}

function safeHref(value: string): string | null {
  try {
    const url = new URL(value);
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
