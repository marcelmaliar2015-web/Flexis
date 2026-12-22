import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMailCheckRun } from "@/features/mailCheck/useMailCheckRun";
import { getMailCheckSettings, mailCheckSettingsQueryKey } from "@/shared/api/mailCheck";

export type MailCheckRunState = ReturnType<typeof useMailCheckRun>;

const MailCheckRunContext = createContext<MailCheckRunState | null>(null);

type MailCheckRunProviderProps = {
  children: ReactNode;
};

export function MailCheckRunProvider({ children }: MailCheckRunProviderProps) {
  const settingsQuery = useQuery({
    queryKey: mailCheckSettingsQueryKey,
    queryFn: getMailCheckSettings,
  });
  const mailCheckRun = useMailCheckRun(settingsQuery.data?.mailboxes ?? []);
  return <MailCheckRunContext.Provider value={mailCheckRun}>{children}</MailCheckRunContext.Provider>;
}

export function useMailCheckRunState(): MailCheckRunState {
  const value = useContext(MailCheckRunContext);
  if (!value) {
    throw new Error("useMailCheckRunState must be used within MailCheckRunProvider.");
  }

  return value;
}
