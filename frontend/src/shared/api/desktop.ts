import { deleteRequest, getJson, postJson } from "@/shared/api/client";

/** A Flexis Desktop pairing request, as the approval page shows it (ADR 060). */
export type DesktopPairingRequest = {
  userCode: string;
  deviceName: string;
  platform: string;
  appVersion: string;
  requestIp: string;
  requestedAt: string;
  expiresAt: string;
  status: "pending" | "approved" | "denied" | "expired";
};

export type DesktopDevice = {
  id: string;
  name: string;
  platform: string;
  appVersion: string;
  createdAt: string;
  lastSeenAt: string | null;
  lastIp: string;
  online: boolean;
};

export type DesktopRelease = {
  version: string;
  notes: string;
  publishedAt: string;
  fileName: string;
  size: number;
  downloadUrl: string;
  channel: "stable" | "beta";
  critical: boolean;
};

export const desktopDevicesQueryKey = ["desktop", "devices"] as const;
export const desktopReleasesQueryKey = ["desktop", "releases"] as const;
export const desktopPairingQueryKey = (code: string) => ["desktop", "pairing", code] as const;

export function getDesktopPairing(code: string): Promise<DesktopPairingRequest> {
  return getJson<DesktopPairingRequest>(`/api/desktop/pair/${encodeURIComponent(code)}`);
}

export function decideDesktopPairing(code: string, approve: boolean): Promise<DesktopPairingRequest> {
  return postJson<DesktopPairingRequest>(
    `/api/desktop/pair/${encodeURIComponent(code)}/${approve ? "approve" : "deny"}`,
    {},
  );
}

export function listDesktopDevices(): Promise<DesktopDevice[]> {
  return getJson<DesktopDevice[]>("/api/desktop/devices");
}

export function revokeDesktopDevice(id: string): Promise<void> {
  return deleteRequest(`/api/desktop/devices/${encodeURIComponent(id)}`);
}

export function listDesktopReleases(): Promise<DesktopRelease[]> {
  return getJson<DesktopRelease[]>("/api/desktop/releases");
}
