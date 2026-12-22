import Box from "@mui/material/Box";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { Table2 } from "lucide-react";
import { useState } from "react";
import type { UsageView } from "@/features/usage/UsagePage";
import { CardHint, EmptyState, GroupTable, UsageCard } from "@/features/usage/usageUi";
import { TableSkeleton } from "@/ui/page";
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
    <UsageCard
      title="Breakdown"
      icon={<Table2 size={18} aria-hidden />}
      subtitle={`Where the ${view.rangeLabel.toLowerCase()} cost went, largest first.`}
      action={
        <ToggleButtonGroup
          size="small"
          exclusive
          value={dimension}
          aria-label="Group by"
          onChange={(_event, value: Dimension | null) => value && setDimension(value)}
          sx={{ display: { xs: "none", md: "inline-flex" } }}
        >
          {dimensions.map((item) => (
            <ToggleButton key={item.id} value={item.id}>
              By {item.id === "key" ? "API key" : item.label.toLowerCase()}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      }
    >
      <Box sx={{ display: "grid", gap: 2 }}>
        <Box sx={{ display: { xs: "block", md: "none" }, overflowX: "auto" }}>
          <ToggleButtonGroup size="small" exclusive value={dimension} aria-label="Group by" onChange={(_event, value: Dimension | null) => value && setDimension(value)}>
            {dimensions.map((item) => (
              <ToggleButton key={item.id} value={item.id} sx={{ whiteSpace: "nowrap" }}>
                {item.id === "key" ? "API key" : item.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
        {groups && groups.length > 0 ? (
          <GroupTable groups={groups} total={summary?.range.costUsd ?? 0} timeZone={timeZone} firstColumn={current.column} onPick={pick} />
        ) : summary ? (
          <EmptyState title={dimension === "profile" ? "No resume generation in this period" : "No usage in this period"} icon={Table2}>
            Try a longer period or clear the filters.
          </EmptyState>
        ) : view.failed ? (
          <EmptyState>Not available right now. Use Retry above.</EmptyState>
        ) : (
          <Box sx={{ border: 1, borderColor: "divider", borderRadius: "12px", overflow: "hidden" }}>
            <TableSkeleton rows={6} columns={6} />
          </Box>
        )}
        <CardHint>Click a row to filter every tab by it. Profile only applies to resume generation.</CardHint>
      </Box>
    </UsageCard>
  );
}
