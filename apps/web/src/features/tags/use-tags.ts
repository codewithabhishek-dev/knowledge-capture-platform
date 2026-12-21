"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Tag } from "@knowledge-capture/shared";
import { apiRequest } from "@/lib/api-request";

export const tagsKey = ["tags"] as const;
// Cache entries holding the tags of one capture (see features/captures/use-captures.ts).
const captureTagsPrefix = ["captures", "tags"] as const;

// The backend lists tags alphabetically ignoring case; keep cache edits in that order.
const byName = (a: Tag, b: Tag) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

// The API caps a page at 100 tags and the UI loads one page.
export function useTags() {
  return useQuery({
    queryKey: tagsKey,
    queryFn: () => apiRequest<Tag[]>("/tags?limit=100"),
  });
}

export function useCreateTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => apiRequest<Tag>("/tags", { method: "POST", body: { name } }),
    onSuccess: (tag) => {
      queryClient.setQueryData<Tag[]>(tagsKey, (tags) => (tags ? [...tags, tag].sort(byName) : tags));
    },
  });
}

/** Writes an updated tag into every cache that holds it, so no list needs refetching. */
function replaceTag(queryClient: QueryClient, tag: Tag) {
  const replace = (tags?: Tag[]) => tags?.map((t) => (t.id === tag.id ? tag : t)).sort(byName);
  queryClient.setQueryData<Tag[]>(tagsKey, replace);
  queryClient.setQueriesData<Tag[]>({ queryKey: captureTagsPrefix }, replace);
}

export function useRenameTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      apiRequest<Tag>(`/tags/${id}`, { method: "PATCH", body: { name } }),
    onSuccess: (tag) => replaceTag(queryClient, tag),
  });
}

/** Stars or un-stars a tag; favourites are pinned first in the sidebar and on the Tags page. */
export function useSetTagFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isFavorite }: { id: string; isFavorite: boolean }) =>
      apiRequest<Tag>(`/tags/${id}`, { method: "PATCH", body: { is_favorite: isFavorite } }),
    onSuccess: (tag) => replaceTag(queryClient, tag),
  });
}

/** Favourites first; the (alphabetical) order inside each group is kept. */
export function favouritesFirst(tags: Tag[]): Tag[] {
  return [...tags.filter((t) => t.is_favorite), ...tags.filter((t) => !t.is_favorite)];
}

function dropTag(queryClient: QueryClient, id: string) {
  const without = (tags?: Tag[]) => tags?.filter((t) => t.id !== id);
  queryClient.setQueryData<Tag[]>(tagsKey, without);
  // The backend removes the capture links with the tag, so mirror that in every cached capture.
  queryClient.setQueriesData<Tag[]>({ queryKey: captureTagsPrefix }, without);
}

/** Deleting a tag removes its links to captures; the captures themselves are kept. */
export function useDeleteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/tags/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => {
      dropTag(queryClient, id);
      // Lists filtered by this tag are stale; unfiltered lists do not contain tags.
      void queryClient.invalidateQueries({ queryKey: ["captures", "list"] });
    },
  });
}
