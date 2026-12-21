import { describe, expect, it } from "vitest";
import {
  captureListPath,
  countActiveFilters,
  EMPTY_FILTERS,
  filtersToSearchParams,
  parseCaptureFilters,
} from "./capture-query";

const WS = "11111111-1111-4111-8111-111111111111";

describe("captureListPath", () => {
  it("requests the default page and sort when unfiltered", () => {
    expect(captureListPath(EMPTY_FILTERS)).toBe("/captures?limit=25&offset=0&sort=created_desc");
  });

  it("asks only for favorites when the Favorites page sets the filter, and never writes it to the URL", () => {
    const filters = { ...EMPTY_FILTERS, isFavorite: true };
    expect(new URL(captureListPath(filters), "http://x").searchParams.get("is_favorite")).toBe("true");
    expect(new URL(captureListPath(EMPTY_FILTERS), "http://x").searchParams.has("is_favorite")).toBe(false);
    expect(filtersToSearchParams(filters).toString()).toBe("");
  });

  it("maps the workspace to workspace_id and repeats tag_ids (AND semantics on the server)", () => {
    const path = captureListPath({ ...EMPTY_FILTERS, workspaceId: WS, tagIds: ["a", "b"] });
    const params = new URL(path, "http://x").searchParams;
    expect(params.get("workspace_id")).toBe(WS);
    expect(params.getAll("tag_ids")).toEqual(["a", "b"]);
  });

  it("sends search, type, format, date range and offset", () => {
    const params = new URL(
      captureListPath({
        ...EMPTY_FILTERS,
        q: " fastapi ",
        captureType: "note",
        contentFormat: "markdown",
        createdFrom: "2026-01-01",
        createdTo: "2026-01-31",
        sort: "relevance",
        page: 2,
      }),
      "http://x",
    ).searchParams;
    expect(Object.fromEntries(params)).toMatchObject({
      q: "fastapi",
      capture_type: "note",
      content_format: "markdown",
      created_from: "2026-01-01T00:00:00Z",
      created_to: "2026-01-31T23:59:59Z",
      sort: "relevance",
      offset: "50",
    });
  });
});

describe("URL state", () => {
  it("round-trips filters and omits defaults", () => {
    const filters = { ...EMPTY_FILTERS, q: "x", workspaceId: WS, tagIds: ["a", "b"], page: 1, sort: "created_asc" as const };
    const params = filtersToSearchParams(filters);
    expect(parseCaptureFilters(params)).toEqual(filters);
    expect(filtersToSearchParams(EMPTY_FILTERS).toString()).toBe("");
  });

  it("reads the sidebar's workspace and tag links", () => {
    const parsed = parseCaptureFilters(new URLSearchParams(`workspace=${WS}&tag=t1`));
    expect(parsed.workspaceId).toBe(WS);
    expect(parsed.tagIds).toEqual(["t1"]);
  });

  it("ignores invalid values and relevance sort without a search text", () => {
    const parsed = parseCaptureFilters(new URLSearchParams("type=bogus&sort=relevance&page=-3&from=nope"));
    expect(parsed).toMatchObject({ captureType: null, sort: "created_desc", page: 0, createdFrom: null });
  });

  it("counts only the filters shown in the popover", () => {
    expect(countActiveFilters({ ...EMPTY_FILTERS, tagIds: ["a"], captureType: "page", q: "x" })).toBe(2);
  });
});
