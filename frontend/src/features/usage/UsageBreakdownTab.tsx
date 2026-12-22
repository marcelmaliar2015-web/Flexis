import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import type { UsageView } from "@/features/usage/UsagePage";
import { EmptyState, GroupTable, Panel, PanelHeader } from "@/features/usage/usageUi";
import type { UsageGroup } from "@/shared/types/usage";

type Dimension = "key" | "purpose" | "model" | "profile";

const dimensions: { id: Dimension; label: string; column: string }[] = [
  { id: "purpose", label: "Purpose", column: "Used for" },
  { id: "model", label: "Model", column: "Model" },
  { id: "key", label: "API key", column: "API key" },
  { id: "profile", label: "Profile", column: "Profile" },
];

/** Full tables by purpose, model, key or profile, with share of cost; a row click filters the page. */
export function UsageBreakdownTab({ view }: { view: UsageView }) {
  const { summary, filter, timeZone } = view;
  const [dimension, setDimension] = useState<Dimension>("purpose");
  const groups =
    dimension === "key" ? summary?.byKey : dimension === "purpose" ? summary?.byPurpose : dimension === "model" ? summary?.byModel : summary?.byProfile;
  const current = dimensions.find((item) => item.id === dimension) ?? dimensions[0];

  function pick(group: UsageGroup) {
    if (dimension === "key") filter({ key: group.key });
    if (dimension === "purpose") {
      const [feature, purpose] = group.key.split("|");
      filter({ feature, purpose });
    }
    if (dimension === "model") filter({ model: group.key });
    if (dimension === "profile") filter({ profileId: group.key });
  }

  return (
    <Panel>
      <Stack spacing={2}>
        <PanelHeader
          title="Breakdown"
          subtitle={`Where the ${view.rangeLabel.toLowerCase()} cost went, largest first.`}
          action={
            <ToggleButtonGroup size="small" exclusive value={dimension} onChange={(_event, value: Dimension | null) => value && setDimension(value)}>
              {dimensions.map((item) => (
                <ToggleButton key={item.id} value={item.id}>
                  By {item.id === "key" ? "API key" : item.label.toLowerCase()}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          }
        />
        {groups && groups.length > 0 ? (
          <GroupTable groups={groups} total={summary?.range.costUsd ?? 0} timeZone={timeZone} firstColumn={current.column} onPick={pick} />
        ) : summary ? (
          <EmptyState>{dimension === "profile" ? "No resume generation in this period." : "No usage in this period."}</EmptyState>
        ) : (
          <EmptyState>{view.failed ? "Not available right now. Use Retry above." : "Loading…"}</EmptyState>
        )}
        <Typography variant="caption" color="text.secondary">
          Click a row to filter every tab by it. Profile only applies to resume generation.
        </Typography>
      </Stack>
    </Panel>
  );
}
