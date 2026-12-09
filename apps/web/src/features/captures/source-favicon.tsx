import { Globe } from "lucide-react";
import type { Capture } from "@knowledge-capture/shared";
import { displayFaviconUrl } from "@knowledge-capture/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/**
 * The website's icon for a capture, in a fixed 16 px slot so loading never shifts the layout.
 * The address is untrusted page content: it is re-validated (http/https only), loaded by the
 * browser without our referrer, and any failure (none known, blocked, 404, not an image) shows
 * the globe. Decorative: the source name next to it carries the meaning.
 */
export function SourceFavicon({
  capture,
  className,
}: {
  capture: Pick<Capture, "source_favicon_url" | "source_url">;
  className?: string;
}) {
  const src = displayFaviconUrl(capture.source_favicon_url, capture.source_url);
  return (
    <Avatar data-testid="source-favicon" aria-hidden="true" className={cn("size-4 rounded-sm after:hidden", className)}>
      {/* key: a different address starts a fresh load instead of inheriting the old failure. */}
      {src && (
        <AvatarImage
          key={src}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          // White backing keeps dark logos visible in the dark theme.
          className="rounded-sm bg-white object-contain p-px"
        />
      )}
      <AvatarFallback className="rounded-sm bg-transparent text-muted-foreground">
        <Globe className="size-3.5" />
      </AvatarFallback>
    </Avatar>
  );
}
