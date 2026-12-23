import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Building2, Plug } from "lucide-react";
import type { ReactNode } from "react";
import { Inset, SubSection } from "@/features/automation/automationUi";
import { CompanyDirectory } from "@/features/automation/fetch/CompanyDirectory";
import { JobrightConnection } from "@/features/automation/fetch/JobrightConnection";
import { boardEngines } from "@/features/automation/fetch/fetchUi";
import type { FetchEngineInfo, FetchOverview } from "@/shared/types/jobFetch";
import { SectionCard, StatusChip } from "@/ui/page";

function EngineRow({ engine, children }: { engine: FetchEngineInfo; children?: ReactNode }) {
  return (
    <Box
      component="li"
      aria-label={engine.name}
      sx={{ display: "grid", gap: 1, py: 1.75, "& + &": { borderTop: 1, borderColor: "divider" } }}
    >
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.5, flexDirection: { xs: "column", sm: "row" } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h4" sx={{ fontSize: 14.5, fontWeight: 650, m: 0 }}>
            {engine.name}
          </Typography>
          <Typography sx={{ fontSize: 13, color: "text.secondary", mt: "2px" }}>{engine.description}</Typography>
        </Box>
        <Box sx={{ display: "grid", justifyItems: { sm: "end" }, gap: 0.5, flexShrink: 0, maxWidth: { sm: 320 } }}>
          <StatusChip status={engine.ready ? "Ready" : "Not ready"} tone={engine.ready ? "green" : "amber"} />
          <Typography sx={{ fontSize: 12.5, color: engine.ready ? "text.secondary" : "warning.main", textAlign: { sm: "right" } }}>{engine.status}</Typography>
        </Box>
      </Box>
      {children}
    </Box>
  );
}

/** Engines & connections: readiness per engine, the jobright session, and the shared company directory. */
export function EnginesSection({
  overview,
  canEditSession,
  canEdit,
  timeZone,
}: {
  overview: FetchOverview;
  canEditSession: boolean;
  canEdit: boolean;
  timeZone: string;
}) {
  const jobright = overview.engines.find((engine) => engine.key === "jobright");
  const others = overview.engines.filter((engine) => engine.key !== "jobright" && !boardEngines.has(engine.key));
  const boards = overview.engines.filter((engine) => boardEngines.has(engine.key));

  return (
    <SectionCard
      title="Engines & connections"
      icon={<Plug size={18} />}
      description="Where jobs come from. Turn engines on per feed; here you connect accounts and manage the company boards."
    >
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, mt: -1.75 }}>
        {jobright ? (
          <EngineRow engine={jobright}>
            <JobrightConnection account={overview.jobright} canEdit={canEditSession} timeZone={timeZone} />
          </EngineRow>
        ) : null}
        {others.map((engine) => (
          <EngineRow key={engine.key} engine={engine} />
        ))}
        {boards.map((engine) => (
          <EngineRow key={engine.key} engine={engine} />
        ))}
      </Box>
      {boards.length > 0 ? (
        <Box sx={{ mt: 1 }}>
          <Inset>
            <SubSection
              title="Company directory"
              description="Greenhouse, Lever and Ashby have no global search, so their engines read every enabled company board listed here. Boards are found in the job links already in your sheets, or added by URL."
              action={<Building2 size={18} aria-hidden />}
            >
              <CompanyDirectory canEdit={canEdit} timeZone={timeZone} />
            </SubSection>
          </Inset>
        </Box>
      ) : null}
    </SectionCard>
  );
}
