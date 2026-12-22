import { useSyncExternalStore } from "react";
import { getActiveGroupId } from "@/shared/api/activeGroup";
import { isAbortError } from "@/shared/api/client";
import { streamAssistantChat, type ChatHistoryMessage } from "@/features/assistant/api";
import type {
  AssistantDoneEvent,
  AssistantErrorEvent,
  AssistantFilters,
  AssistantResultsEvent,
  AssistantSearchRequest,
  AssistantSource,
  AssistantToolEvent,
} from "@/features/assistant/types";

export type AssistantTab = "search" | "ask";

export type ChatMessageStatus = "streaming" | "done" | "error" | "stopped";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  status: ChatMessageStatus;
  /** Tool activity, newest last. */
  tools: AssistantToolEvent[];
  results: AssistantResultsEvent[];
  error: AssistantErrorEvent | null;
  done: AssistantDoneEvent | null;
  /** The question this answer belongs to (for Retry). */
  question?: string;
};

export type AssistantState = {
  open: boolean;
  tab: AssistantTab;
  expanded: boolean;
  /** Bumped when something asks the active input to take focus. */
  focusNonce: number;
  search: { query: string; filters: AssistantFilters };
  chat: { messages: ChatMessage[]; streaming: boolean; draft: string };
};

const emptyFilters: AssistantFilters = { profile: null, status: null, source: null };

let state: AssistantState = {
  open: false,
  tab: "search",
  expanded: false,
  focusNonce: 0,
  search: { query: "", filters: emptyFilters },
  chat: { messages: [], streaming: false, draft: "" },
};

const listeners = new Set<() => void>();
let controller: AbortController | null = null;

function set(update: (current: AssistantState) => AssistantState) {
  state = update(state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAssistantState<T>(select: (current: AssistantState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}

export function getAssistantState(): AssistantState {
  return state;
}

let group: string | null | undefined;

/** A chat or search from one group must not carry over into another (ADR 061): reset when the group changes. */
function syncGroup() {
  const current = getActiveGroupId();
  if (group !== undefined && group !== current) {
    controller?.abort();
    controller = null;
    set((value) => ({
      ...value,
      search: { query: "", filters: emptyFilters },
      chat: { messages: [], streaming: false, draft: "" },
    }));
  }
  group = current;
}

let nextId = 0;
const newId = () => `m${Date.now().toString(36)}${(nextId += 1).toString(36)}`;

/** Opens the panel (on a tab) and focuses its input. */
export function openAssistant(tab?: AssistantTab) {
  syncGroup();
  set((current) => ({ ...current, open: true, tab: tab ?? current.tab, focusNonce: current.focusNonce + 1 }));
}

export function closeAssistant() {
  set((current) => ({ ...current, open: false }));
}

export function setAssistantTab(tab: AssistantTab) {
  set((current) => ({ ...current, tab, focusNonce: current.focusNonce + 1 }));
}

export function setAssistantExpanded(expanded: boolean) {
  set((current) => ({ ...current, expanded }));
}

export function setSearchQuery(query: string) {
  set((current) => ({ ...current, search: { ...current.search, query } }));
}

export function setSearchFilters(filters: Partial<AssistantFilters>) {
  set((current) => ({ ...current, search: { ...current.search, filters: { ...current.search.filters, ...filters } } }));
}

export function setChatDraft(draft: string) {
  set((current) => ({ ...current, chat: { ...current.chat, draft } }));
}

/** "Open in Search" from an answer: applies the same query and filters on the Search tab. */
export function openInSearch(request: AssistantSearchRequest) {
  set((current) => ({
    ...current,
    open: true,
    tab: "search",
    focusNonce: current.focusNonce + 1,
    search: {
      query: request.query ?? "",
      filters: {
        profile: request.profile ?? null,
        status: request.status ?? null,
        source: (request.source as AssistantSource | null | undefined) ?? null,
      },
    },
  }));
}

/** "Ask AI instead" from Search: carries the query over as a question. */
export function askInstead(query: string) {
  set((current) => ({ ...current, tab: "ask", focusNonce: current.focusNonce + 1 }));
  void ask(query);
}

export function newChat() {
  controller?.abort();
  controller = null;
  set((current) => ({ ...current, chat: { messages: [], streaming: false, draft: "" }, focusNonce: current.focusNonce + 1 }));
}

export function stopAnswer() {
  controller?.abort();
}

function patchMessage(id: string, patch: (message: ChatMessage) => ChatMessage) {
  set((current) => ({
    ...current,
    chat: {
      ...current.chat,
      messages: current.chat.messages.map((message) => (message.id === id ? patch(message) : message)),
    },
  }));
}

function history(messages: ChatMessage[]): ChatHistoryMessage[] {
  return messages
    .filter((message) => message.role === "user" || (message.status === "done" && message.text.trim().length > 0))
    .map((message) => ({ role: message.role, content: message.text }))
    .slice(-16);
}

/** Sends a question and streams the answer into the chat. */
export async function ask(question: string) {
  const text = question.trim();
  if (!text || state.chat.streaming) {
    return;
  }
  syncGroup();

  const user: ChatMessage = { id: newId(), role: "user", text, status: "done", tools: [], results: [], error: null, done: null };
  const answer: ChatMessage = {
    id: newId(),
    role: "assistant",
    text: "",
    status: "streaming",
    tools: [],
    results: [],
    error: null,
    done: null,
    question: text,
  };
  const messages = [...state.chat.messages, user];
  set((current) => ({ ...current, chat: { messages: [...messages, answer], streaming: true, draft: "" } }));

  controller?.abort();
  const own = new AbortController();
  controller = own;
  try {
    await streamAssistantChat(
      history(messages),
      (event) => {
        switch (event.type) {
          case "delta":
            patchMessage(answer.id, (message) => ({ ...message, text: message.text + event.data.text }));
            break;
          case "tool":
            patchMessage(answer.id, (message) => {
              const others = message.tools.filter((tool) => tool.id !== event.data.id);
              return { ...message, tools: [...others, event.data] };
            });
            break;
          case "results":
            patchMessage(answer.id, (message) => ({ ...message, results: [...message.results, event.data] }));
            break;
          case "done":
            patchMessage(answer.id, (message) => ({ ...message, status: "done", done: event.data }));
            break;
          case "error":
            patchMessage(answer.id, (message) => ({ ...message, status: "error", error: event.data }));
            break;
        }
      },
      own.signal,
    );
  } catch (error) {
    if (isAbortError(error) || own.signal.aborted) {
      patchMessage(answer.id, (message) => ({ ...message, status: message.status === "streaming" ? "stopped" : message.status }));
    } else {
      patchMessage(answer.id, (message) => ({
        ...message,
        status: "error",
        error: { code: "internal", message: "Something went wrong while answering. Try again." },
      }));
    }
  } finally {
    if (controller === own) {
      controller = null;
    }
    set((current) => ({ ...current, chat: { ...current.chat, streaming: false } }));
  }
}

/** Re-asks the question of an answer, replacing that answer (and anything after it). */
export function retry(answerId: string) {
  const index = state.chat.messages.findIndex((message) => message.id === answerId);
  const answer = state.chat.messages[index];
  if (index < 1 || !answer?.question || state.chat.streaming) {
    return;
  }
  set((current) => ({ ...current, chat: { ...current.chat, messages: current.chat.messages.slice(0, index - 1) } }));
  void ask(answer.question);
}

/** Test/preview hook: replace the whole state. */
export function __setAssistantState(next: Partial<AssistantState>) {
  set((current) => ({ ...current, ...next }));
}
