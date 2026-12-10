// Isolated demo data for the landing-page showcase. It mirrors the shape of the real capture
// library (workspaces, tags, web captures and notes) but never touches the backend.

export type PreviewWorkspace = { id: string; name: string };
export type PreviewTag = { id: string; name: string };
/** "extension" = saved with the browser extension; "manual" = created on the website. */
export type CaptureOrigin = "extension" | "manual";

export type PreviewCapture = {
  id: string;
  title: string;
  content: string;
  /** Notes created by hand have no source page. */
  sourceUrl: string | null;
  origin: CaptureOrigin;
  workspaceId: string;
  tagIds: string[];
  createdAt: string; // ISO, UTC
  updatedAt: string; // ISO, UTC
};

export type CaptureFilters = { query: string; workspaceId: string | null; tagIds: string[] };

export const NO_FILTERS: CaptureFilters = { query: "", workspaceId: null, tagIds: [] };

// Fixed "today" so server and client render the same dates (no hydration mismatch).
export const DEMO_NOW = "2026-12-10T09:30:00Z";

export const WORKSPACES: PreviewWorkspace[] = [
  { id: "ai", name: "AI Research" },
  { id: "backend", name: "Backend Engineering" },
  { id: "data", name: "Databases" },
];

export const TAGS: PreviewTag[] = [
  { id: "ai", name: "ai" },
  { id: "python", name: "python" },
  { id: "backend", name: "backend" },
  { id: "database", name: "database" },
  { id: "performance", name: "performance" },
];

export const PREVIEW_CAPTURES: PreviewCapture[] = [
  {
    id: "c1",
    title: "Understanding Transformer Architecture",
    content:
      "A transformer processes a whole sequence at once. Each token attends to every other token through self-attention, so long-range relationships do not have to travel step by step through a recurrent state.\n\nMulti-head attention runs several attention functions in parallel, letting the model look at different relationships at the same time. Positional encodings give the model the word order that attention alone does not provide.",
    sourceUrl: "https://deeplearning-notes.example/transformers",
    origin: "extension",
    workspaceId: "ai",
    tagIds: ["ai"],
    createdAt: "2026-12-10T08:50:00Z",
    updatedAt: "2026-12-10T08:50:00Z",
  },
  {
    id: "c2",
    title: "FastAPI Dependency Injection",
    content:
      "Depends() lets a handler declare what it needs, such as a database session or the current user, and FastAPI resolves it per request. Dependencies can depend on other dependencies, and results are cached within one request.\n\nThat makes authentication, scope checks and sessions reusable without copying code into each endpoint, and easy to replace in tests.",
    sourceUrl: "https://fastapi-guides.example/dependencies",
    origin: "extension",
    workspaceId: "backend",
    tagIds: ["python", "backend"],
    createdAt: "2026-12-09T16:20:00Z",
    updatedAt: "2026-12-09T16:20:00Z",
  },
  {
    id: "c3",
    title: "PostgreSQL Index Optimization",
    content:
      "An index only helps when the planner can use it. Check EXPLAIN ANALYZE before adding one, and prefer composite indexes whose column order matches the filters and sort of the real query.\n\nPartial indexes keep the index small when queries only touch a subset of rows, for example rows that are not soft-deleted.",
    sourceUrl: "https://pg-performance.example/indexes",
    origin: "extension",
    workspaceId: "data",
    tagIds: ["database", "performance"],
    createdAt: "2026-12-08T11:05:00Z",
    updatedAt: "2026-12-09T07:40:00Z",
  },
  {
    id: "c4",
    title: "Building Reliable AI Agents",
    content:
      "Reliable agents keep each step small and checkable. Give tools narrow inputs, validate their outputs, and log every decision so a failed run can be replayed.\n\nRetrieval over a well-organized library usually beats stuffing everything into one long prompt.",
    sourceUrl: "https://agent-engineering.example/reliability",
    origin: "extension",
    workspaceId: "ai",
    tagIds: ["ai", "backend"],
    createdAt: "2026-12-06T13:15:00Z",
    updatedAt: "2026-12-06T13:15:00Z",
  },
  {
    id: "c5",
    title: "Python Async Programming",
    content:
      "async def functions return coroutines that only run when awaited or scheduled. Await points are where other tasks get a turn, so a blocking call inside a coroutine stalls the whole event loop.\n\nUse asyncio.gather to run independent awaits together, and move blocking work to a thread.",
    sourceUrl: "https://python-patterns.example/asyncio",
    origin: "extension",
    workspaceId: "backend",
    tagIds: ["python", "performance"],
    createdAt: "2026-12-04T09:00:00Z",
    updatedAt: "2026-12-04T09:00:00Z",
  },
  {
    id: "c6",
    title: "Note: Ownership checks belong in queries",
    content:
      "Row-level security is a second lock, not a replacement. Every query on user-owned data still filters by the authenticated user's id, so one missing policy never exposes another user's captures.",
    sourceUrl: null,
    origin: "manual",
    workspaceId: "data",
    tagIds: ["database", "backend"],
    createdAt: "2026-12-02T18:30:00Z",
    updatedAt: "2026-12-03T08:10:00Z",
  },
];

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dateTimeFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

export const formatShortDate = (iso: string) => dateFormat.format(new Date(iso));
export const formatDateTime = (iso: string) => `${dateTimeFormat.format(new Date(iso))} UTC`;

export function sourceDomain(url: string | null): string | null {
  return url ? new URL(url).hostname : null;
}

/** One-line preview of the content, as the real capture list shows. */
export function contentPreview(content: string): string {
  return content.replace(/\s+/g, " ").trim();
}

export function workspaceName(id: string): string {
  return WORKSPACES.find((w) => w.id === id)?.name ?? id;
}

export function tagName(id: string): string {
  return TAGS.find((t) => t.id === id)?.name ?? id;
}

/** Same rules for the list, keyboard navigation and the palette. Tags use AND semantics, like the API. */
export function matchesFilters(capture: PreviewCapture, filters: CaptureFilters): boolean {
  const needle = filters.query.trim().toLowerCase();
  if (filters.workspaceId && capture.workspaceId !== filters.workspaceId) return false;
  if (!filters.tagIds.every((id) => capture.tagIds.includes(id))) return false;
  if (!needle) return true;
  return capture.title.toLowerCase().includes(needle) || capture.content.toLowerCase().includes(needle);
}

/** Editing text or moving a capture counts as an update; tagging does not (as in the real API). */
export function applyPatch(capture: PreviewCapture, patch: Partial<PreviewCapture>): PreviewCapture {
  const touchesRecord = "title" in patch || "content" in patch || "workspaceId" in patch;
  return { ...capture, ...patch, ...(touchesRecord ? { updatedAt: DEMO_NOW } : {}) };
}
