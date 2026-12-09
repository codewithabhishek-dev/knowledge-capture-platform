"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useSidebar } from "@/components/ui/sidebar";

// On mobile the sidebar is a sheet that stays open after a link is chosen. Every sidebar choice
// (page, workspace, tag) changes the path or the query string, so closing on that change covers
// them all without wiring each link. Renders nothing; needs a Suspense boundary (search params).
export function CloseSidebarOnNavigate() {
  const { setOpenMobile } = useSidebar();
  const location = `${usePathname()}?${useSearchParams().toString()}`;
  // This component mounts each time the sheet opens, so only a change after mount may close it.
  const mountedLocation = useRef(location);

  useEffect(() => {
    if (mountedLocation.current === location) return;
    mountedLocation.current = location;
    setOpenMobile(false);
  }, [location, setOpenMobile]);

  return null;
}
