import Link from "next/link";
import { Heart } from "lucide-react";
import type { Capture } from "@knowledge-capture/shared";
import { useCaptureTags } from "@/features/captures/use-captures";
import { SourceFavicon } from "@/features/captures/source-favicon";
import { HangingTags } from "@/features/tags/hanging-tags";
import { CAPTURE_TYPE_LABELS, capturePreview } from "@/features/captures/capture-labels";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";

interface CaptureListItemProps {
  capture: Capture;
  workspaceName?: string;
  selected: boolean;
  /** Link that selects this capture while keeping the current filters. */
  href: string;
}

export function CaptureListItem({ capture, workspaceName, selected, href }: CaptureListItemProps) {
  const preview = capturePreview(capture);
  // The list API carries no tags, so each card reads its own (cached, shared with the detail view).
  const tags = useCaptureTags(capture.id).data ?? [];
  const hasTags = tags.length > 0;
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "relative block rounded-md border border-transparent py-2.5 pr-3 pl-8 outline-none transition-colors duration-150",
          "hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring",
          selected && "border-border bg-accent",
        )}
      >
        {/* Punched hole in the card's upper-left corner; the thread below it leads to the tags. */}
        <span
          aria-hidden="true"
          className="absolute top-3.5 left-3 size-2 rounded-full bg-background shadow-[inset_0_0_0_1px_var(--border),inset_0_1px_2px_rgba(0,0,0,0.25)]"
        />
        <div className="relative">
          {hasTags && (
            <span aria-hidden="true" className="absolute top-[11px] -left-4 bottom-0 w-px bg-muted-foreground/45" />
          )}
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <span className="truncate">{capture.title}</span>
            {capture.is_favorite && (
              <Heart aria-label="Favorite" role="img" className="size-3.5 shrink-0 fill-red-500 text-red-500" />
            )}
          </p>
          {preview && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{preview}</p>}
          <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <SourceFavicon capture={capture} className="shrink-0" />
            {capture.source_domain && <span className="max-w-[40%] truncate">{capture.source_domain}</span>}
            {capture.source_domain && <span aria-hidden="true">·</span>}
            <span>{CAPTURE_TYPE_LABELS[capture.capture_type]}</span>
            {workspaceName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{workspaceName}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <time dateTime={capture.created_at} className="shrink-0">
              {formatDate(capture.created_at)}
            </time>
          </p>
        </div>
        {hasTags && <HangingTags tags={tags} attach="string" className="-ml-6" />}
      </Link>
    </li>
  );
}
