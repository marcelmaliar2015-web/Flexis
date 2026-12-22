import { deleteJson, getJson, postJson, putJson } from "@/shared/api/client";
import type { AiApiKeyBoard, AiApiKeyCreate, AiApiKeyUpdate, AiModels } from "@/shared/types/aiKeys";

export const aiKeysQueryKey = ["ai-keys"] as const;

export function aiKeyModelsQueryKey(apiKeyId: string) {
  return ["ai-keys", "models", apiKeyId] as const;
}

export function getAiKeyBoard(): Promise<AiApiKeyBoard> {
  return getJson<AiApiKeyBoard>("/api/ai-keys");
}

export function createAiKey(request: AiApiKeyCreate): Promise<AiApiKeyBoard> {
  return postJson<AiApiKeyBoard>("/api/ai-keys", request);
}

export function updateAiKey(id: string, request: AiApiKeyUpdate): Promise<AiApiKeyBoard> {
  return putJson<AiApiKeyBoard>(`/api/ai-keys/${id}`, request);
}

export function deleteAiKey(id: string): Promise<AiApiKeyBoard> {
  return deleteJson<AiApiKeyBoard>(`/api/ai-keys/${id}`);
}

/** Models the key can use. A rejected key fails here, so this doubles as the Test action. */
export function listAiKeyModels(id: string): Promise<AiModels> {
  return getJson<AiModels>(`/api/ai-keys/${id}/models`);
}

/** `model` undefined keeps the saved model; "" means the default (resume profiles only). */
export function assignMailCheckKey(apiKeyId: string | null, model?: string): Promise<AiApiKeyBoard> {
  return putJson<AiApiKeyBoard>("/api/ai-keys/assignments/mail-check", { apiKeyId, model: model ?? null });
}

export function assignResumeProfileKey(
  profileId: string,
  apiKeyId: string | null,
  model?: string,
): Promise<AiApiKeyBoard> {
  return putJson<AiApiKeyBoard>(`/api/ai-keys/assignments/resume-profiles/${profileId}`, {
    apiKeyId,
    model: model ?? null,
  });
}
