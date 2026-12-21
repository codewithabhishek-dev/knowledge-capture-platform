import type { CaptureContentFormat, CaptureType } from "@knowledge-capture/shared";

// Page size for the list. 25 keeps the list quick to scan; the API allows up to 100.
export const CAPTURE_PAGE_SIZE = 25;

export type CaptureSort = "created_desc" | "created_asc" | "updated_desc" | "relevance";

export const DEFAULT_SORT: CaptureSort = "created_desc";
const SORTS: CaptureSort[] = ["created_desc", "created_asc", "updated_desc", "relevance"];
const TYPES: CaptureType[] = ["page", "selection", "note"];
const FORMATS: CaptureContentFormat[] = ["text", "markdown", "html"];

/** Everything the capture list can be filtered by. Mirrors GET /captures (see docs/api-contract.md). */
export interface CaptureFilters {
  q: string;
  workspaceId: string | null;
  tagIds: string[];
  captureType: CaptureType | null;
  contentFormat: CaptureContentFormat | null;
  /** yyyy-mm-dd, inclusive on both ends. */
  createdFrom: string | null;
  createdTo: string | null;
  /** Only favourites. Not in the URL: the Favorites page sets it, other views leave it off. */
  isFavorite: boolean;
  sort: CaptureSort;
  /** Zero-based page number. */
  page: number;
}

export const EMPTY_FILTERS: CaptureFilters = {
  q: "",
  workspaceId: null,
  tagIds: [],
  captureType: null,
  contentFormat: null,
  createdFrom: null,
  createdTo: null,
  isFavorite: false,
  sort: DEFAULT_SORT,
  page: 0,
};

function pick<T extends string>(value: string | null, allowed: T[]): T | null {
  return allowed.find((candidate) => candidate === value) ?? null;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// URL parameter names. `workspace` and `tag` already exist in the sidebar links.
export function parseCaptureFilters(params: URLSearchParams): CaptureFilters {
  const q = params.get("q") ?? "";
  const sort = pick(params.get("sort"), SORTS) ?? DEFAULT_SORT;
  const page = Number.parseInt(params.get("page") ?? "0", 10);
  const date = (name: string) => {
    const value = params.get(name);
    return value && DATE_PATTERN.test(value) ? value : null;
  };
  return {
    q,
    workspaceId: params.get("workspace"),
    tagIds: params.getAll("tag"),
    captureType: pick(params.get("type"), TYPES),
    contentFormat: pick(params.get("format"), FORMATS),
    createdFrom: date("from"),
    createdTo: date("to"),
    isFavorite: false,
    // relevance needs a search text; the API answers 422 otherwise.
    sort: sort === "relevance" && !q.trim() ? DEFAULT_SORT : sort,
    page: Number.isInteger(page) && page > 0 ? page : 0,
  };
}

/** Writes filters back to URL parameters, omitting defaults so URLs stay short. */
export function filtersToSearchParams(filters: CaptureFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.workspaceId) params.set("workspace", filters.workspaceId);
  filters.tagIds.forEach((id) => params.append("tag", id));
  if (filters.captureType) params.set("type", filters.captureType);
  if (filters.contentFormat) params.set("format", filters.contentFormat);
  if (filters.createdFrom) params.set("from", filters.createdFrom);
  if (filters.createdTo) params.set("to", filters.createdTo);
  if (filters.sort !== DEFAULT_SORT) params.set("sort", filters.sort);
  if (filters.page > 0) params.set("page", String(filters.page));
  return params;
}

export function countActiveFilters(filters: CaptureFilters): number {
  return [
    filters.tagIds.length > 0,
    filters.captureType,
    filters.contentFormat,
    filters.createdFrom,
    filters.createdTo,
  ].filter(Boolean).length;
}

/** Builds the GET /captures path for the given filters. */
export function captureListPath(filters: CaptureFilters): string {
  const params = new URLSearchParams({
    limit: String(CAPTURE_PAGE_SIZE),
    offset: String(filters.page * CAPTURE_PAGE_SIZE),
    sort: filters.sort,
  });
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.workspaceId) params.set("workspace_id", filters.workspaceId);
  // Repeated parameter; the backend ANDs them.
  filters.tagIds.forEach((id) => params.append("tag_ids", id));
  if (filters.captureType) params.set("capture_type", filters.captureType);
  if (filters.contentFormat) params.set("content_format", filters.contentFormat);
  if (filters.isFavorite) params.set("is_favorite", "true");
  // Date inputs are calendar days; send them as UTC day boundaries.
  if (filters.createdFrom) params.set("created_from", `${filters.createdFrom}T00:00:00Z`);
  if (filters.createdTo) params.set("created_to", `${filters.createdTo}T23:59:59Z`);
  return `/captures?${params}`;
}
