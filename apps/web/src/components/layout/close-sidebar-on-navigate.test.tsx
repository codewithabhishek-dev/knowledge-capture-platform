// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/app", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
const setOpenMobile = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/sidebar", () => ({ useSidebar: () => ({ setOpenMobile }) }));

import { CloseSidebarOnNavigate } from "./close-sidebar-on-navigate";

afterEach(() => {
  cleanup();
  setOpenMobile.mockReset();
});

describe("CloseSidebarOnNavigate", () => {
  it("closes the mobile sidebar when the page or the filter in the URL changes", () => {
    const { rerender } = render(<CloseSidebarOnNavigate />);
    expect(setOpenMobile).not.toHaveBeenCalled(); // opening the sheet must not close it

    nav.pathname = "/app/captures";
    rerender(<CloseSidebarOnNavigate />);
    expect(setOpenMobile).toHaveBeenLastCalledWith(false);

    setOpenMobile.mockReset();
    nav.search = "tag=t1";
    rerender(<CloseSidebarOnNavigate />);
    expect(setOpenMobile).toHaveBeenLastCalledWith(false);
  });

  it("does nothing while the location stays the same", () => {
    const { rerender } = render(<CloseSidebarOnNavigate />);
    setOpenMobile.mockReset();
    rerender(<CloseSidebarOnNavigate />);
    expect(setOpenMobile).not.toHaveBeenCalled();
  });
});
