import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { presetFacts } from "@/features/automation/fetch/fetchUi";
import { ConfirmDialog } from "@/features/jobApplication/jobApplicationUi";
import { deleteFetchPreset, duplicateFetchPreset, fetchErrorMessage, jobFetchRootQueryKey } from "@/shared/api/jobFetch";
import type { FetchOverview, FetchPreset } from "@/shared/types/jobFetch";
import { EmptyState, SectionCard } from "@/ui/page";

/** Search presets: named filter packages that feeds pick. */
export function PresetsSection({
  overview,
  readOnly,
  onEdit,
}: {
  overview: FetchOverview;
  readOnly: boolean;
  /** null = new preset. */
  onEdit: (preset: FetchPreset | null) => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<FetchPreset | null>(null);

  const duplicateMutation = useMutation({
    mutationFn: (preset: FetchPreset) => duplicateFetchPreset(preset.id),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
    },
    onError: (failure) => setError(fetchErrorMessage(failure, "Could not duplicate the preset.")),
  });
  const deleteMutation = useMutation({
    mutationFn: (preset: FetchPreset) => deleteFetchPreset(preset.id),
    onSuccess: async () => {
      setToDelete(null);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
    },
    onError: (failure) => {
      setToDelete(null);
      setError(fetchErrorMessage(failure, "Could not delete the preset."));
    },
  });

  return (
    <SectionCard
      title="Search presets"
      icon={<SlidersHorizontal size={18} />}
      description="Named filter packages (age, remote, locations, language, title and JD words, visa rules). Each feed uses one; several feeds can share one."
      actions={
        <Button size="small" startIcon={<Plus size={15} />} disabled={readOnly} onClick={() => onEdit(null)}>
          New preset
        </Button>
      }
    >
      <Box sx={{ display: "grid", gap: 1.5 }}>
        {error ? (
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}
        {overview.presets.length === 0 ? (
          <EmptyState compact animated={false} icon={SlidersHorizontal} title="No presets" description="Create one to start a feed." />
        ) : (
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr", lg: "repeat(2, minmax(0, 1fr))" } }}>
            {overview.presets.map((preset) => {
              const facts = presetFacts(preset.filters, overview.options.locations);
              const used = preset.usedBy.length > 0;
              return (
                <Box
                  component="li"
                  key={preset.id}
                  aria-label={`Preset ${preset.name}`}
                  sx={{ border: 1, borderColor: "divider", borderRadius: "10px", p: 1.75, display: "grid", gap: 0.75, minWidth: 0 }}
                >
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography component="h3" sx={{ fontSize: 14.5, fontWeight: 650, m: 0, overflowWrap: "anywhere" }}>
                        {preset.name}
                      </Typography>
                      {preset.description ? (
                        <Typography sx={{ fontSize: 12.5, color: "text.secondary", mt: "2px" }}>{preset.description}</Typography>
                      ) : null}
                    </Box>
                    <Box sx={{ display: "flex", gap: 0.25, flexShrink: 0 }}>
                      <Tooltip title={readOnly ? "View" : "Edit"}>
                        <IconButton size="small" aria-label={`${readOnly ? "View" : "Edit"} ${preset.name}`} onClick={() => onEdit(preset)}>
                          <Pencil size={15} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Duplicate">
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`Duplicate ${preset.name}`}
                            disabled={readOnly || duplicateMutation.isPending}
                            onClick={() => duplicateMutation.mutate(preset)}
                          >
                            <Copy size={15} />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title={used ? `Used by ${preset.usedBy.join(", ")}. Choose another preset there first.` : "Delete"}>
                        <span>
                          <IconButton
                            size="small"
                            color="error"
                            aria-label={`Delete ${preset.name}`}
                            disabled={readOnly || used}
                            onClick={() => setToDelete(preset)}
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Box>
                  </Box>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                    {facts.map((fact) => (
                      <Box
                        key={fact}
                        component="span"
                        sx={{ fontSize: 12, lineHeight: "18px", px: 0.75, borderRadius: "6px", bgcolor: "surface.subtle", border: 1, borderColor: "divider", color: "text.secondary" }}
                      >
                        {fact}
                      </Box>
                    ))}
                  </Box>
                  <Typography sx={{ fontSize: 12.5, color: used ? "text.primary" : "text.secondary" }}>
                    {used ? `Used by ${preset.usedBy.join(", ")}` : "Not used by any feed"}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      <ConfirmDialog
        open={toDelete !== null}
        title={`Delete "${toDelete?.name ?? ""}"?`}
        description="The preset is removed. Feeds are not affected because none uses it."
        confirmLabel="Delete preset"
        pending={deleteMutation.isPending}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </SectionCard>
  );
}
