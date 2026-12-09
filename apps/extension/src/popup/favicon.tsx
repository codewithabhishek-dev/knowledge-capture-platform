import { useEffect, useState } from "react";
import { GlobeIcon } from "./icons";

/**
 * The page's icon in a fixed 16 px slot, so loading never shifts the layout. A missing, blocked or
 * broken image shows the globe instead. Decorative: the title next to it carries the meaning.
 */
export function Favicon({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span className="favicon" aria-hidden="true">
      {src && !failed ? (
        // The address is the page's own claim; never send our referrer to it.
        <img src={src} alt="" width={16} height={16} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <GlobeIcon />
      )}
    </span>
  );
}
