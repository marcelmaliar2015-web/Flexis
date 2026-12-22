export type MicrosoftClientSettings = {
  clientId: string;
  hasSecret: boolean;
  /** True when the active group has no client of its own and uses the Flexis group's (ADR 061). */
  inherited?: boolean;
};
