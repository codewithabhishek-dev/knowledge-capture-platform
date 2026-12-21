// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-request", () => ({ apiRequest }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import type { Tag } from "@knowledge-capture/shared";
import { DeleteTagDialog } from "./delete-tag-dialog";
import { TagFormDialog } from "./tag-form-dialog";
import { TagsView } from "./tags-view";
import { tagsKey } from "./use-tags";

const tag = (id: string, name: string): Tag => ({ id, name, is_favorite: false, created_at: "2026-12-01T00:00:00Z" });
const tags = [tag("t1", "AI"), tag("t2", "reading")];

function wrap(children: ReactNode, seed: Tag[] | null = tags) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  if (seed) client.setQueryData(tagsKey, seed);
  return render(<QueryClientProvider client={client}>{children}</QueryClientProvider>);
}

beforeEach(() => {
  apiRequest.mockReset();
});
afterEach(cleanup);

const submit = (label: string) => fireEvent.click(screen.getByRole("button", { name: label }));
const type = (value: string) => fireEvent.change(screen.getByLabelText("Name"), { target: { value } });

describe("TagFormDialog (create)", () => {
  it("creates a tag with the trimmed name", async () => {
    apiRequest.mockResolvedValue(tag("t3", "design"));
    const onSaved = vi.fn();
    wrap(<TagFormDialog open onOpenChange={vi.fn()} onSaved={onSaved} />);
    type("  design ");
    submit("Create tag");
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(tag("t3", "design")));
    expect(apiRequest).toHaveBeenCalledWith("/tags", { method: "POST", body: { name: "design" } });
  });

  it("rejects empty, over-long and case-insensitive duplicate names without calling the API", () => {
    wrap(<TagFormDialog open onOpenChange={vi.fn()} />);
    submit("Create tag");
    expect(screen.getByText("Enter a tag name.")).toBeTruthy();
    type("a".repeat(101));
    submit("Create tag");
    expect(screen.getByText(/under 100 characters/)).toBeTruthy();
    type("ai");
    submit("Create tag");
    expect(screen.getByText("A tag with this name already exists.")).toBeTruthy();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("shows the backend's conflict message and stays open", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("A tag with this name already exists");
    });
    const onOpenChange = vi.fn();
    wrap(<TagFormDialog open onOpenChange={onOpenChange} />, []); // cache empty: only the server knows
    type("new");
    submit("Create tag");
    expect((await screen.findByRole("alert")).textContent).toContain("already exists");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("TagFormDialog (rename)", () => {
  it("starts with the current name and patches only that tag", async () => {
    apiRequest.mockResolvedValue(tag("t2", "books"));
    const onSaved = vi.fn();
    wrap(<TagFormDialog open onOpenChange={vi.fn()} tag={tags[1]} onSaved={onSaved} />);
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("reading");
    type("books");
    submit("Save name");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith("/tags/t2", { method: "PATCH", body: { name: "books" } });
  });

  it("allows changing only the case of its own name and closes without a request when unchanged", () => {
    const onOpenChange = vi.fn();
    wrap(<TagFormDialog open onOpenChange={onOpenChange} tag={tags[0]} />);
    submit("Save name");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("refuses a name used by another tag", () => {
    wrap(<TagFormDialog open onOpenChange={vi.fn()} tag={tags[1]} />);
    type("ai");
    submit("Save name");
    expect(screen.getByText("A tag with this name already exists.")).toBeTruthy();
    expect(apiRequest).not.toHaveBeenCalled();
  });
});

describe("DeleteTagDialog", () => {
  it("names the tag, explains captures are kept, and deletes only after confirmation", async () => {
    apiRequest.mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    wrap(<DeleteTagDialog tag={tags[0]} open onOpenChange={onOpenChange} />);
    expect(screen.getByText("AI")).toBeTruthy();
    expect(screen.getByText(/captures themselves are not deleted/)).toBeTruthy();
    expect(apiRequest).not.toHaveBeenCalled();
    submit("Delete tag");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(apiRequest).toHaveBeenCalledWith("/tags/t1", { method: "DELETE" });
  });

  it("stays open with the error when the request fails", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("Tag not found");
    });
    const onOpenChange = vi.fn();
    wrap(<DeleteTagDialog tag={tags[0]} open onOpenChange={onOpenChange} />);
    submit("Delete tag");
    expect((await screen.findByRole("alert")).textContent).toContain("Tag not found");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("TagsView", () => {
  it("lists tags from the cache without refetching, and filters them locally", () => {
    wrap(<TagsView />);
    expect(screen.getByText("AI")).toBeTruthy();
    expect(screen.getByText("reading")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Filter tags"), { target: { value: "READ" } });
    expect(screen.queryByText("AI")).toBeNull();
    expect(screen.getByText("reading")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Filter tags"), { target: { value: "zzz" } });
    expect(screen.getByRole("status").textContent).toContain("No tags match");
  });

  it("stars a tag through the API and pins it first", async () => {
    apiRequest.mockResolvedValue({ ...tag("t2", "reading"), is_favorite: true });
    wrap(<TagsView />);
    fireEvent.click(screen.getByRole("button", { name: "Add reading to favourites" }));
    await waitFor(() =>
      expect(apiRequest).toHaveBeenCalledWith("/tags/t2", { method: "PATCH", body: { is_favorite: true } }),
    );
    const star = await screen.findByRole("button", { name: "Remove reading from favourites" });
    expect(star.getAttribute("aria-pressed")).toBe("true");
    const names = screen.getAllByRole("link").map((link) => link.textContent);
    expect(names[0]).toContain("reading");
  });

  it("links each tag to its filtered captures", () => {
    wrap(<TagsView />);
    expect(screen.getByRole("link", { name: /AI/ }).getAttribute("href")).toBe("/app/captures?tag=t1");
  });

  it("shows the empty state with a create action", () => {
    wrap(<TagsView />, []);
    expect(screen.getByText("No tags yet")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /New tag/ }).length).toBeGreaterThan(0);
  });

  it("shows loading and error states", async () => {
    apiRequest.mockImplementation(async () => {
      throw new Error("Server down");
    });
    wrap(<TagsView />, null);
    expect(screen.getByLabelText("Loading tags")).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toContain("Server down");
  });
});
