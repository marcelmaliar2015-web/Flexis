export type GoogleConnectionStatus = {
  configured: boolean;
  connected: boolean;
  googleEmail: string | null;
  connectedAt: string | null;
  capabilities: string[];
  fallbackClients: GoogleFallbackClient[];
};

export type GoogleFallbackClient = {
  clientCredentialId: string;
  label: string;
  isMain: boolean;
  linked: boolean;
  rateLimitedUntil: string | null;
};

export type GoogleConnectStart = {
  authorizationUrl: string;
};

export type GoogleClientSettings = {
  clientId: string;
  hasSecret: boolean;
};

export type GoogleClientItem = {
  id: string;
  label: string;
  clientId: string;
  priority: number;
  hasSecret: boolean;
  connectionCount: number;
};

export type SaveGoogleClientRequest = {
  label: string;
  clientId: string;
  clientSecret: string | null;
};
