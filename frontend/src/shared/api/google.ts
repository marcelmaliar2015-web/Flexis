import { deleteRequest, getJson, postJson, putJson } from "@/shared/api/client";
import type {
  GoogleClientItem,
  GoogleClientSettings,
  GoogleConnectStart,
  GoogleConnectionStatus,
  SaveGoogleClientRequest,
} from "@/shared/types/google";

export const googleConnectionQueryKey = ["google-connection"] as const;

export const googleClientQueryKey = ["google-client"] as const;

export const googleClientsQueryKey = ["google-clients"] as const;

export function getGoogleConnection(): Promise<GoogleConnectionStatus> {
  return getJson<GoogleConnectionStatus>("/api/google/connections");
}

export function startGoogleConnection(returnUrl: string): Promise<GoogleConnectStart> {
  return postJson<GoogleConnectStart>("/api/google/connections/start", { returnUrl });
}

export function disconnectGoogleConnection(): Promise<void> {
  return deleteRequest("/api/google/connections");
}

export function getGoogleClient(): Promise<GoogleClientSettings> {
  return getJson<GoogleClientSettings>("/api/google/client");
}

export function listGoogleClients(): Promise<GoogleClientItem[]> {
  return getJson<GoogleClientItem[]>("/api/google/clients");
}

export function createGoogleClient(request: SaveGoogleClientRequest): Promise<GoogleClientItem> {
  return postJson<GoogleClientItem>("/api/google/clients", request);
}

export function updateGoogleClient(id: string, request: SaveGoogleClientRequest): Promise<GoogleClientItem> {
  return putJson<GoogleClientItem>(`/api/google/clients/${id}`, request);
}

export function deleteGoogleClient(id: string): Promise<void> {
  return deleteRequest(`/api/google/clients/${id}`);
}

export function moveGoogleClient(id: string, direction: "Up" | "Down"): Promise<GoogleClientItem[]> {
  return postJson<GoogleClientItem[]>(`/api/google/clients/${id}/move`, { direction });
}

export function startGoogleFallbackLink(clientId: string, returnUrl: string): Promise<GoogleConnectStart> {
  return postJson<GoogleConnectStart>(`/api/google/connections/fallback-clients/${clientId}/start`, { returnUrl });
}

export function unlinkGoogleFallback(clientId: string): Promise<void> {
  return deleteRequest(`/api/google/connections/fallback-clients/${clientId}`);
}
