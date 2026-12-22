import { getJson, postJson, putJson } from "@/shared/api/client";
import { getAccessToken } from "@/shared/api/accessToken";
import { getActiveGroupId } from "@/shared/api/activeGroup";
import { notifyUnauthorized } from "@/shared/auth/unauthorized";
import { getApiBaseUrl } from "@/shared/config/env";
import { createSseParser } from "@/features/assistant/sse";
import type {
  AssistantChatRole,
  AssistantErrorCode,
  AssistantSearchMeta,
  AssistantSearchRequest,
  AssistantSearchResult,
  AssistantSettings,
  AssistantSettingsUpdate,
  AssistantStatus,
  AssistantStreamEvent,
  AssistantTestResult,
} from "@/features/assistant/types";

export const assistantKeys = {
  meta: ["assistant", "meta"] as const,
  status: ["assistant", "status"] as const,
  settings: ["assistant", "settings"] as const,
};

export function getAssistantMeta(): Promise<AssistantSearchMeta> {
  return getJson<AssistantSearchMeta>("/api/assistant/meta");
}

export function searchAssistant(request: AssistantSearchRequest, signal?: AbortSignal): Promise<AssistantSearchResult> {
  return postJson<AssistantSearchResult>("/api/assistant/search", request, { signal });
}

export function getAssistantStatus(): Promise<AssistantStatus> {
  return getJson<AssistantStatus>("/api/assistant/status");
}

export function getAssistantSettings(): Promise<AssistantSettings> {
  return getJson<AssistantSettings>("/api/assistant/settings");
}

export function updateAssistantSettings(update: AssistantSettingsUpdate): Promise<AssistantSettings> {
  return putJson<AssistantSettings>("/api/assistant/settings", update);
}

export function testAssistant(): Promise<AssistantTestResult> {
  return postJson<AssistantTestResult>("/api/assistant/settings/test", {});
}

export type ChatHistoryMessage = { role: AssistantChatRole; content: string };

/**
 * POST /api/assistant/chat and read the SSE stream (fetch + ReadableStream, so the auth and group headers are
 * sent like every other API call). Aborting the signal closes the request; the server cancels the model call.
 * HTTP failures arrive as an `error` event, never as a throw (except AbortError).
 */
export async function streamAssistantChat(
  messages: ChatHistoryMessage[],
  onEvent: (event: AssistantStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const headers = new Headers({ Accept: "text/event-stream", "Content-Type": "application/json" });
  const token = getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const groupId = getActiveGroupId();
  if (groupId) {
    headers.set("X-Flexis-Group", groupId);
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/assistant/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({ messages }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    onEvent({ type: "error", data: { code: "network", message: "Couldn't reach Flexis. Check your connection and try again." } });
    return;
  }

  if (!response.ok || !response.body) {
    if (response.status === 401) {
      notifyUnauthorized();
    }
    onEvent({ type: "error", data: await httpError(response) });
    return;
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const parser = createSseParser();
  let finished = false;
  const dispatch = (event: string, data: string) => {
    let payload: unknown;
    try {
      payload = JSON.parse(data);
    } catch {
      return;
    }
    if (event === "tool" || event === "delta" || event === "results" || event === "done" || event === "error") {
      if (event === "done" || event === "error") {
        finished = true;
      }
      onEvent({ type: event, data: payload } as AssistantStreamEvent);
    }
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      for (const message of parser.push(value)) {
        dispatch(message.event, message.data);
      }
    }
    for (const message of parser.flush()) {
      dispatch(message.event, message.data);
    }
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    onEvent({ type: "error", data: { code: "network", message: "The connection dropped while answering. Try again." } });
    return;
  } finally {
    reader.releaseLock();
  }

  if (!finished) {
    onEvent({ type: "error", data: { code: "network", message: "The answer stopped before it finished. Try again." } });
  }
}

async function httpError(response: Response): Promise<{ code: AssistantErrorCode; message: string }> {
  let message = "";
  try {
    const body = (await response.json()) as { detail?: string; title?: string };
    message = body.detail || body.title || "";
  } catch {
    message = "";
  }
  if (response.status === 403) {
    return { code: "permission", message: message || "You don't have access to the assistant in this group." };
  }
  if (response.status === 401) {
    return { code: "permission", message: "Your session ended. Sign in again." };
  }
  return { code: "internal", message: message || `The assistant failed (HTTP ${response.status}). Try again.` };
}
