"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { Capture } from "@knowledge-capture/shared";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { apiRequest } from "@/lib/api-request";

// 250 ms: long enough to skip intermediate keystrokes, short enough to feel immediate.
const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_RESULT_LIMIT = 8;

export function captureSearchPath(query: string): string {
  const params = new URLSearchParams({
    q: query,
    sort: "relevance",
    limit: String(SEARCH_RESULT_LIMIT),
  });
  return `/captures?${params}`;
}

/** Full-text search over the user's captures (GET /captures?q=). Idle for blank input. */
export function useCaptureSearch(rawQuery: string) {
  const query = useDebouncedValue(rawQuery.trim(), SEARCH_DEBOUNCE_MS);
  const result = useQuery({
    queryKey: ["captures", "search", query],
    queryFn: () => apiRequest<Capture[]>(captureSearchPath(query)),
    enabled: query.length > 0,
    placeholderData: keepPreviousData,
  });
  // Waiting for the debounce also counts as searching, so "No results" never flashes early.
  const isSearching = rawQuery.trim() !== query || (query.length > 0 && result.isFetching);
  return { ...result, query, isSearching };
}
