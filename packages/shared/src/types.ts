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