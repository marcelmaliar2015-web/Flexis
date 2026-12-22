import { useEffect, useRef, useState } from "react";
import { isAbortError } from "@/shared/api/client";
import { searchAssistant } from "@/features/assistant/api";
import type { AssistantFilters, AssistantSearchResult } from "@/features/assistant/types";

export type AssistantSearchState = {
  /** Last finished result (kept while a newer query loads, so results cross-fade instead of blanking). */
  result: AssistantSearchResult | null;
  /** The query + filters `result` belongs to. */
  resultKey: string;
  loading: boolean;
  error: string | null;
  /** True when there is nothing to search for. */
  idle: boolean;
};

const DEBOUNCE_MS = 250;

function keyOf(query: string, filters: AssistantFilters) {
  return JSON.stringify([query.trim(), filters.profile, filters.status, filters.source]);
}

/** Debounced (250 ms) search that cancels stale requests. */
export function useAssistantSearch(query: string, filters: AssistantFilters, reload = 0): AssistantSearchState {
  const trimmed = query.trim();
  const idle = trimmed.length === 0 && !filters.profile && !filters.status && !filters.source;
  const key = keyOf(query, filters);
  const [state, setState] = useState<Omit<AssistantSearchState, "idle">>({ result: null, resultKey: "", loading: false, error: null });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    controller.current?.abort();
    if (idle) {
      setState((current) => ({ ...current, loading: false, error: null }));
      return;
    }

    setState((current) => ({ ...current, loading: true, error: null }));
    const own = new AbortController();
    controller.current = own;
    const timer = window.setTimeout(async () => {
      try {
        const result = await searchAssistant(
          { query: trimmed, profile: filters.profile, status: filters.status, source: filters.source, limit: 30 },
          own.signal,
        );
        if (!own.signal.aborted) {
          setState({ result, resultKey: key, loading: false, error: null });
        }
      } catch (error) {
        if (isAbortError(error) || own.signal.aborted) {
          return;
        }
        setState((current) => ({
          ...current,
          loading: false,
          error: error instanceof Error ? error.message : "Search failed. Try again.",
        }));
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      own.abort();
    };
    // `key` covers query and filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, idle, reload]);

  return { ...state, idle };
}
