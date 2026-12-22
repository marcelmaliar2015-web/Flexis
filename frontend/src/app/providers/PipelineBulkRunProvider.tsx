import { createContext, useContext, type ReactNode } from "react";
import { usePipelineBulkRun } from "@/features/jobApplication/usePipelineBulkRun";

export type PipelineBulkRunState = ReturnType<typeof usePipelineBulkRun>;

const PipelineBulkRunContext = createContext<PipelineBulkRunState | null>(null);

type PipelineBulkRunProviderProps = {
  children: ReactNode;
};

export function PipelineBulkRunProvider({ children }: PipelineBulkRunProviderProps) {
  const bulkRun = usePipelineBulkRun();
  return <PipelineBulkRunContext.Provider value={bulkRun}>{children}</PipelineBulkRunContext.Provider>;
}

export function usePipelineBulkRunState(): PipelineBulkRunState {
  const value = useContext(PipelineBulkRunContext);
  if (!value) {
    throw new Error("usePipelineBulkRunState must be used within PipelineBulkRunProvider.");
  }

  return value;
}
