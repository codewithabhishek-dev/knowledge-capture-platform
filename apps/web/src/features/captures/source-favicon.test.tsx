// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import type { Capture, Workspace } from "@knowledge-capture/shared";
import { CaptureDetail } from "./capture-detail";
import { CaptureListItem } from "./capture-list-item";
import { SourceFavicon } from "./source-favicon";

// jsdom never loads images. Radix's Avatar probes with `new Image()`, so stub it: addresses
// containing "broken" fail (404, blocked, not an image), everything else loads.
class FakeImage extends EventTarget {
  referrerPolicy = "";
  crossOrigin: string | null = null;
  complete = false;
  naturalWidth = 0;
  set src(value: string) {
    setTimeout(() => {
      const broken = value.includes("broken");
      this.complete = true;
      this.naturalWidth = broken ? 0 : 16;
      this.dispatchEvent(new Event(broken ? "error" : "load"));
    }, 0);
  }
}

const base: Capture = {
  id: "c1", workspace_id: "w1", client_capture_id: null, capture_type: "selection", content_format: "text",
  title: "Git is a distributed version control system",
  content: "Git is a distributed version control system...",
  source_url: "https://github.com/git/git", source_domain: "github.com", source_title: "GitHub",
  source_favicon_url: "https://github.githubassets.com/favicons/favicon.svg",
  is_favorite: false,
  captured_at: "2026-12-01T00:00:00Z", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};
const workspace = { id: "w1", name: "Research", is_default: true } as Workspace;

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.stubGlobal("Image", FakeImage);
  apiRequest.mockReset();
  apiRequest.mockImplementation(async (path: string) => (path.startsWith("/captures/c1") && !path.endsWith("/tags") ? base : []));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const icon = () => screen.getByTestId("source-favicon");
const image = () => icon().querySelector("img");

describe("SourceFavicon", () => {
  it("shows the stored icon, decoratively, without sending a referrer", async () => {
    wrap(<SourceFavicon capture={base} />);
    await waitFor(() => expect(image()?.getAttribute("src")).toBe(base.source_favicon_url));
    expect(image()?.getAttribute("alt")).toBe("");
    expect(icon().getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the fallback icon when the capture has no source URL (a note)", async () => {
    wrap(<SourceFavicon capture={{ source_url: null, source_favicon_url: null }} />);
    await new Promise((r) => setTimeout(r, 10));
    expect(image()).toBeNull();
    expect(icon().querySelector("svg")).not.toBeNull();
  });

  it("falls back to the globe when the image fails to load, without leaving a broken image", async () => {
    wrap(<SourceFavicon capture={{ source_url: "https://example.com/", source_favicon_url: "https://example.com/broken.png" }} />);
    await waitFor(() => expect(icon().querySelector("svg")).not.toBeNull());
    expect(image()).toBeNull();
  });

  it("never loads an unsafe stored address; it uses the site's /favicon.ico instead", async () => {
    wrap(<SourceFavicon capture={{ source_url: "https://example.com/a", source_favicon_url: "javascript:alert(1)" }} />);
    await waitFor(() => expect(image()?.getAttribute("src")).toBe("https://example.com/favicon.ico"));
  });

  it("resolves an icon for a website-created capture that only has a source URL", async () => {
    wrap(<SourceFavicon capture={{ source_url: "https://docs.example.org/guide/page", source_favicon_url: null }} />);
    await waitFor(() => expect(image()?.getAttribute("src")).toBe("https://docs.example.org/favicon.ico"));
  });

  it("has a fixed size and uses theme tokens, so loading cannot shift the layout in either theme", () => {
    wrap(<SourceFavicon capture={base} />);
    expect(icon().className).toContain("size-4");
    expect(icon().querySelector("[data-slot=avatar-fallback]")?.className).toContain("text-muted-foreground");
  });
});

describe("capture list item", () => {
  const item = (capture: Capture) =>
    wrap(<ul><CaptureListItem capture={capture} workspaceName="Research" selected={false} href="/app/captures?capture=c1" /></ul>);

  it("shows the favicon beside the source domain", async () => {
    item(base);
    await waitFor(() => expect(image()?.getAttribute("src")).toBe(base.source_favicon_url));
    const domain = screen.getByText("github.com");
    expect(domain.className).toContain("truncate");
    expect(domain.parentElement?.contains(icon())).toBe(true);
  });

  it("renders a capture without a source URL, with the fallback icon and no domain", () => {
    item({ ...base, capture_type: "note", source_url: null, source_domain: null, source_title: null, source_favicon_url: null });
    expect(screen.queryByText("github.com")).toBeNull();
    expect(icon()).toBeTruthy();
    expect(screen.getByText("Research")).toBeTruthy();
  });

  it("keeps a very long domain from breaking the row", () => {
    item({ ...base, source_domain: "a-very-long-subdomain.".repeat(8) + "example.com" });
    expect(screen.getByText(/a-very-long-subdomain/).className).toContain("truncate");
  });
});

describe("capture detail", () => {
  const detail = () =>
    wrap(<CaptureDetail captureId="c1" placeholder={base} backHref="/app/captures" onDeleted={vi.fn()} />);

  it("shows the favicon next to the source title, with the domain", async () => {
    apiRequest.mockImplementation(async (path: string) =>
      path === "/captures/c1" ? base : path.startsWith("/workspaces") ? [workspace] : [],
    );
    detail();
    await waitFor(() => expect(image()?.getAttribute("src")).toBe(base.source_favicon_url));
    const link = screen.getByRole("link", { name: /GitHub/ });
    expect(link.getAttribute("href")).toBe("https://github.com/git/git");
    expect(link.contains(icon())).toBe(true);
    expect(screen.getByText("github.com")).toBeTruthy();
  });

  it("shows the fallback icon and 'None' for a capture without a source", async () => {
    const note = { ...base, capture_type: "note" as const, source_url: null, source_domain: null, source_title: null, source_favicon_url: null };
    apiRequest.mockImplementation(async (path: string) => (path === "/captures/c1" ? note : path.startsWith("/workspaces") ? [workspace] : []));
    wrap(<CaptureDetail captureId="c1" placeholder={note} backHref="/app/captures" onDeleted={vi.fn()} />);
    await screen.findByText("None");
    expect(icon().querySelector("svg")).not.toBeNull();
  });
});
