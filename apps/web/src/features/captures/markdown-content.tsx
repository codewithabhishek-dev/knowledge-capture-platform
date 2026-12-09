import type { ReactNode } from "react";
import { parseMarkdownDocument, type MarkdownBlock, type MarkdownInline } from "@knowledge-capture/shared";

export function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="max-w-[68ch] space-y-4 text-[15px] leading-7 break-words">
      {renderBlocks(parseMarkdownDocument(content))}
    </div>
  );
}

function renderBlocks(blocks: MarkdownBlock[]): ReactNode[] {
  return blocks.map((block, index) => {
    const key = `${block.type}-${index}`;
    if (block.type === "heading") {
      const Heading = (["h1", "h2", "h3", "h4", "h5", "h6"] as const)[block.level - 1];
      return <Heading key={key} className="font-semibold leading-tight tracking-tight">{renderInline(block.content)}</Heading>;
    }
    if (block.type === "paragraph") return <p key={key}>{renderInline(block.content)}</p>;
    if (block.type === "code") return <pre key={key} className="overflow-x-auto rounded-md border border-border bg-muted p-3 font-mono text-sm leading-6"><code>{block.value}</code></pre>;
    if (block.type === "quote") return <blockquote key={key} className="border-l-2 border-border pl-4 text-muted-foreground">{renderBlocks(block.content)}</blockquote>;
    const List = block.ordered ? "ol" : "ul";
    return (
      <List key={key} className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-6 marker:text-muted-foreground`}>
        {block.items.map((item, itemIndex) => <li key={`${key}-${itemIndex}`} className="pl-1">{renderBlocks(item)}</li>)}
      </List>
    );
  });
}

function renderInline(content: MarkdownInline[]): ReactNode[] {
  return content.map((part, index) => {
    if (part.type === "link") {
      return <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4 hover:text-primary/80">{part.value}</a>;
    }
    if (part.type === "strong") return <strong key={index}>{part.value}</strong>;
    if (part.type === "emphasis") return <em key={index}>{part.value}</em>;
    if (part.type === "strike") return <del key={index}>{part.value}</del>;
    if (part.type === "code") return <code key={index} className="rounded-sm bg-muted px-1 py-0.5 font-mono text-[0.9em]">{part.value}</code>;
    return <span key={index}>{part.value}</span>;
  });
}
