/** Shared types for the Knowledge Capture Platform. */
export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url?: string;
  created_at: string;
  updated_at: string;
}

/** Mirrors the backend `WorkspaceResponse` schema (`/api/v1/workspaces`). */
export interface Workspace {
  id: string;
  owner_user_id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export type CaptureType = "page" | "selection" | "note";
export type CaptureContentFormat = "text" | "markdown" | "html";

/** Mirrors the backend `CaptureResponse` schema (`/api/v1/captures`). */
export interface Capture {
  id: string;
  workspace_id: string;
  client_capture_id: string | null;
  capture_type: CaptureType;
  content_format: CaptureContentFormat;
  title: string;
  content: string;
  source_url: string | null;
  source_domain: string | null;
  source_title: string | null;
  /** The page's icon URL as saved by the client (http/https only), or null. */
  source_favicon_url: string | null;
  is_favorite: boolean;
  captured_at: string;
  created_at: string;
  updated_at: string;
}

/** Mirrors the backend `CaptureListItem` schema: a capture in `GET /api/v1/captures`, with its tags. */
export interface CaptureListItem extends Capture {
  tags: Tag[];
}

/** Mirrors the backend `CaptureSummary` schema (`GET /api/v1/captures/summary`). */
export interface CaptureSummary {
  total: number;
  created_since: number;
  by_workspace: { workspace_id: string; count: number }[];
}

/** Mirrors the backend `TagResponse` schema (`/api/v1/tags`). */
export interface Tag {
  id: string;
  name: string;
  is_favorite: boolean;
  created_at: string;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  created_at: string;
}

export interface Item {
  id: string;
  workspace_id: string;
  user_id: string;
  title: string;
  content: string;
  source_url?: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface SearchResult {
  items: Item[];
  total: number;
  page: number;
  page_size: number;
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
  success: boolean;
}