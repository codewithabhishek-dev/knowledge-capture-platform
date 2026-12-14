"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Workspace } from "@knowledge-capture/shared";
import { apiRequest } from "@/lib/api-request";

export const workspacesKey = ["workspaces"] as const;

// The API caps a page at 100; the sidebar shows them all in one list.
export function useWorkspaces() {
  return useQuery({
    queryKey: workspacesKey,
    queryFn: () => apiRequest<Workspace[]>("/workspaces?limit=100"),
  });
}

export interface CreateWorkspaceInput {
  name: string;
  description?: string;
}

export function useCreateWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWorkspaceInput) =>
      apiRequest<Workspace>("/workspaces", { method: "POST", body: input }),
    onSuccess: () => {
      // Background refetch; not awaited so the dialog does not wait for it.
      void queryClient.invalidateQueries({ queryKey: workspacesKey });
    },
  });
}

/** Deleting is refused (409) while the workspace still holds captures; the API's message is surfaced. */
export function useDeleteWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/workspaces/${id}`, { method: "DELETE" }),
    // Deleting the default promotes another workspace, so refetch rather than patch the list.
    onSuccess: () => {
      // Background refetch; not awaited so the dialog does not wait for it.
      void queryClient.invalidateQueries({ queryKey: workspacesKey });
    },
  });
}

export interface UpdateWorkspaceInput {
  id: string;
  name: string;
  /** null clears the description (the API treats an explicit null that way). */
  description: string | null;
}

export function useUpdateWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateWorkspaceInput) =>
      apiRequest<Workspace>(`/workspaces/${id}`, { method: "PATCH", body }),
    onSuccess: () => {
      // Background refetch; not awaited so the dialog does not wait for it.
      void queryClient.invalidateQueries({ queryKey: workspacesKey });
    },
  });
}
