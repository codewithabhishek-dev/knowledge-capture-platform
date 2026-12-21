"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { Capture, CaptureContentFormat, CaptureListItem, CaptureSummary, CaptureType, Tag } from "@knowledge-capture/shared";
import { captureListPath, type CaptureFilters } from "@/features/captures/capture-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-request";

// ["captures", "list" | "detail" | "tags" | "search", ...]. Invalidating a list also covers
// the search palette (key "search"), which shows the same captures.
export const captureKeys = {
  list: (filters: CaptureFilters) => ["captures", "list", filters] as const,
  detail: (id: string) => ["captures", "detail", id] as const,
  tags: (id: string) => ["captures", "tags", id] as const,
};

// Marks the lists stale and refetches them in the background. Deliberately not awaited:
// a mutation's onSuccess that returns this promise keeps the save button busy until every
// list has been refetched, which made each Save wait for several extra requests.
function invalidateLists(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ["captures", "list"] });
  void queryClient.invalidateQueries({ queryKey: ["captures", "search"] });
  // Dashboard counts change whenever a capture is created, edited or deleted.
  void queryClient.invalidateQueries({ queryKey: ["captures", "summary"] });
}

// Captures also arrive from the browser extension, which this page cannot hear about: the
// backend has no push channel, and the extension saves while another window has the focus.
// So an open library re-reads its list every 15 s (TanStack pauses this while the tab is hidden)
// and immediately when the tab becomes visible again. One small GET per interval is enough
// here; WebSockets or Supabase Realtime would add infrastructure for no visible gain.
export const LIBRARY_REFRESH_MS = 15_000;

export function useCaptures(filters: CaptureFilters) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: captureKeys.list(filters),
    queryFn: async () => {
      const captures = await apiRequest<CaptureListItem[]>(captureListPath(filters));
      // The list carries each capture's tags, so cards and the detail view read them from the
      // tags cache instead of making one request per capture.
      for (const capture of captures) {
        if (capture.tags) queryClient.setQueryData(captureKeys.tags(capture.id), capture.tags);
      }
      return captures;
    },
    // Keep the previous page on screen while the next one loads.
    placeholderData: keepPreviousData,
    refetchInterval: LIBRARY_REFRESH_MS,
    // The provider turns focus refetching off for everything else; the library wants it.
    refetchOnWindowFocus: true,
    // Short, so coming back to the tab refetches, but not on every re-render.
    staleTime: 5_000,
  });
}

/** Dashboard counts; `since` is an ISO instant that `created_since` counts from. */
export function useCaptureSummary(since: string) {
  return useQuery({
    queryKey: ["captures", "summary", since] as const,
    queryFn: () => apiRequest<CaptureSummary>(`/captures/summary?since=${encodeURIComponent(since)}`),
    // Extension captures arrive unseen, so the counts refresh like the library list does.
    refetchInterval: LIBRARY_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

export function useCapture(id: string | null, enabled = true) {
  return useQuery({
    queryKey: captureKeys.detail(id ?? ""),
    queryFn: () => apiRequest<Capture>(`/captures/${id}`),
    enabled: Boolean(id) && enabled,
  });
}

export function useCaptureTags(id: string | null) {
  return useQuery({
    queryKey: captureKeys.tags(id ?? ""),
    queryFn: () => apiRequest<Tag[]>(`/captures/${id}/tags`),
    enabled: Boolean(id),
  });
}

export interface CaptureInput {
  workspace_id: string;
  capture_type: CaptureType;
  content_format: CaptureContentFormat;
  title: string;
  content: string;
  source_url: string | null;
}

export function useCreateCapture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CaptureInput) =>
      apiRequest<Capture>("/captures", {
        method: "POST",
        // client_capture_id makes a retried submit idempotent on the server.
        body: { ...input, client_capture_id: crypto.randomUUID() },
      }),
    onSuccess: (capture) => {
      queryClient.setQueryData(captureKeys.detail(capture.id), capture);
      invalidateLists(queryClient);
    },
  });
}

export function useUpdateCapture(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: Partial<CaptureInput>) =>
      apiRequest<Capture>(`/captures/${id}`, { method: "PATCH", body: changes }),
    onSuccess: (capture) => {
      // The PATCH response is the full capture, so the detail view updates without a refetch.
      queryClient.setQueryData(captureKeys.detail(id), capture);
      invalidateLists(queryClient);
    },
  });
}

type ListSnapshot = [readonly unknown[], CaptureListItem[] | undefined][];

/**
 * Stars or un-stars a capture. The heart changes at once (optimistic): the detail and every cached
 * list are edited before the request is sent, and put back if it fails. In a list filtered to
 * favorites (`filters.isFavorite`), an un-starred capture leaves immediately.
 */
export function useSetCaptureFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ capture, isFavorite }: { capture: Capture; isFavorite: boolean }) =>
      apiRequest<Capture>(`/captures/${capture.id}`, { method: "PATCH", body: { is_favorite: isFavorite } }),
    onMutate: async ({ capture, isFavorite }) => {
      // A refetch that is already running would overwrite the optimistic value with old data.
      await queryClient.cancelQueries({ queryKey: ["captures", "list"] });
      await queryClient.cancelQueries({ queryKey: captureKeys.detail(capture.id) });

      const previousDetail = queryClient.getQueryData<Capture>(captureKeys.detail(capture.id));
      const previousLists: ListSnapshot = queryClient.getQueriesData<CaptureListItem[]>({
        queryKey: ["captures", "list"],
      });

      // Seeded from the capture on screen, which may only be a list row (no detail cached yet).
      queryClient.setQueryData<Capture>(captureKeys.detail(capture.id), {
        ...(previousDetail ?? capture),
        is_favorite: isFavorite,
      });
      for (const [key, list] of previousLists) {
        if (!list) continue;
        const onlyFavorites = (key[2] as CaptureFilters | undefined)?.isFavorite === true;
        queryClient.setQueryData<CaptureListItem[]>(
          key,
          !isFavorite && onlyFavorites
            ? list.filter((c) => c.id !== capture.id)
            : list.map((c) => (c.id === capture.id ? { ...c, is_favorite: isFavorite } : c)),
        );
      }
      return { previousDetail, previousLists, captureId: capture.id };
    },
    onError: (error, _vars, context) => {
      if (context) {
        queryClient.setQueryData(captureKeys.detail(context.captureId), context.previousDetail);
        for (const [key, list] of context.previousLists) queryClient.setQueryData(key, list);
      }
      toast.error(error.message);
    },
    onSuccess: (capture) => {
      queryClient.setQueryData(captureKeys.detail(capture.id), capture);
      // Brings in a newly starred capture that no cached favorites list had yet.
      invalidateLists(queryClient);
    },
  });
}

export function useDeleteCapture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/captures/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: captureKeys.detail(id) });
      queryClient.removeQueries({ queryKey: captureKeys.tags(id) });
      invalidateLists(queryClient);
    },
  });
}

/**
 * PUT replaces the capture's complete tag set; the response is the resulting set.
 * The capture id is a variable because a new capture only gets its id after it is created.
 */
export function useReplaceCaptureTags() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ captureId, tagIds }: { captureId: string; tagIds: string[] }) =>
      apiRequest<Tag[]>(`/captures/${captureId}/tags`, { method: "PUT", body: { tag_ids: tagIds } }),
    onSuccess: (tags, { captureId }) => {
      queryClient.setQueryData(captureKeys.tags(captureId), tags);
      // A tag-filtered list may now include or exclude this capture.
      invalidateLists(queryClient);
    },
  });
}
