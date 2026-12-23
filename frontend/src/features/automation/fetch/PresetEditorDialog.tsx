import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import TextField from "@mui/material/TextField";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { PresetFiltersEditor, presetFiltersValid } from "@/features/automation/fetch/PresetFiltersEditor";
import { DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { createFetchPreset, fetchErrorMessage, jobFetchRootQueryKey, updateFetchPreset } from "@/shared/api/jobFetch";
import type { FetchOptions, FetchPreset, FetchPresetFilters } from "@/shared/types/jobFetch";

const maxName = 100;
const maxDescription = 500;

/**
 * Create or edit a search preset. Mount with a `key` per preset so the form starts from its saved values.
 * `preset` null = new preset (starts from the default filters).
 */
export function PresetEditorDialog({
  open,
  preset,
  options,
  readOnly,
  onClose,
}: {
  open: boolean;
  preset: FetchPreset | null;
  options: FetchOptions;
  readOnly: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const queryClient = useQueryClient();
  const [name, setName] = useState(preset?.name ?? "");
  const [description, setDescription] = useState(preset?.description ?? "");
  const [filters, setFilters] = useState<FetchPresetFilters>(() => ({ ...(preset?.filters ?? options.defaultFilters) }));
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const request = { name: name.trim(), description: description.trim(), filters };
      return preset ? updateFetchPreset(preset.id, request) : createFetchPreset(request);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: jobFetchRootQueryKey });
      onClose();
    },
    onError: (failure) => setError(fetchErrorMessage(failure, "Could not save the preset.")),
  });

  const nameError = name.trim().length === 0 ? "Give the preset a name." : name.trim().length > maxName ? `${maxName} characters at most.` : null;
  const descriptionError = description.length > maxDescription ? `${maxDescription} characters at most.` : null;
  const canSave = !readOnly && nameError === null && descriptionError === null && presetFiltersValid(filters) && !mutation.isPending;
  const usedBy = preset?.usedBy ?? [];

  return (
    <Dialog open={open} onClose={mutation.isPending ? undefined : onClose} fullWidth maxWidth="md" fullScreen={fullScreen} scroll="paper">
      <DialogHeading
        icon={SlidersHorizontal}
        title={preset ? `Edit preset · ${preset.name}` : "New search preset"}
        description={
          usedBy.length > 0
            ? `Used by ${usedBy.join(", ")}. Changes apply from their next run.`
            : "A named filter package you can pick on any feed."
        }
        onClose={onClose}
        closeDisabled={mutation.isPending}
      />
      <DialogContent dividers>
        <Box component="form" noValidate onSubmit={(event) => event.preventDefault()} sx={{ display: "grid", gap: 2.5, pt: 1 }}>
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) minmax(0, 2fr)" } }}>
            <TextField
              label="Name"
              size="small"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={name.length > 0 && nameError !== null}
              helperText={name.length > 0 && nameError ? nameError : "For example: United States · Remote"}
              disabled={readOnly}
              autoFocus={!preset}
              slotProps={{ htmlInput: { maxLength: maxName + 20 } }}
            />
            <TextField
              label="Description"
              size="small"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              error={descriptionError !== null}
              helperText={descriptionError ?? "Optional. What this preset is for."}
              disabled={readOnly}
            />
          </Box>
          <PresetFiltersEditor
            value={filters}
            defaults={options.defaultFilters}
            postedWithinOptions={options.postedWithinOptions}
            locationOptions={options.locations}
            disabled={readOnly || mutation.isPending}
            onChange={setFilters}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
        {error ? (
          <Alert severity="error" sx={{ flex: "1 1 100%" }} onClose={() => setError(null)}>
            {error}
          </Alert>
        ) : null}
        <Button variant="text" color="inherit" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button disabled={!canSave} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          {preset ? "Save preset" : "Create preset"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
