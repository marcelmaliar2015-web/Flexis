import Box from "@mui/material/Box";
import ListSubheader from "@mui/material/ListSubheader";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { LabeledControl } from "@/ui/page";
import { aiKeyModelsQueryKey, listAiKeyModels } from "@/shared/api/aiKeys";
import type { AiProvider } from "@/shared/types/aiKeys";

type ModelOption = {
  id: string;
  /** Short description; empty for models Flexis doesn't describe. */
  note: string;
  input: number | null;
  output: number | null;
  priceNote?: string | null;
};

/**
 * Built-in choices so the dropdown works even when the provider's model list cannot be fetched.
 * Prices are list rates in USD per 1M input / output tokens; the server's price table is used when it loads.
 */
export const knownAiModels: Record<AiProvider, ModelOption[]> = {
  anthropic: [
    { id: "claude-haiku-5-5", note: "fastest, lowest cost", input: 0.1, output: 0.5 },
    { id: "claude-sonnet-5-5", note: "balanced", input: 2, output: 10 },
    { id: "claude-opus-5-5", note: "highest quality", input: 4, output: 20 },
    { id: "claude-fable-5-2", note: "most capable, slow", input: 8, output: 40 },
  ],
  openai: [
    { id: "gpt-4.1-nano", note: "lowest cost", input: 0.1, output: 0.4 },
    { id: "gpt-4.1-mini", note: "low cost", input: 0.4, output: 1.6 },
    { id: "gpt-4o-mini", note: "low cost", input: 0.15, output: 0.6 },
    { id: "gpt-5-mini", note: "", input: 0.25, output: 2 },
    { id: "gpt-4.1", note: "", input: 2, output: 8 },
    { id: "gpt-4o", note: "", input: 2.5, output: 10 },
    { id: "gpt-5", note: "", input: 1.25, output: 10 },
  ],
};

function money(value: number): string {
  return `$${value < 1 ? value.toFixed(2).replace(/0$/, "") : value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export function priceText(option: Pick<ModelOption, "input" | "output">): string {
  return option.input === null || option.output === null
    ? "price unknown"
    : `${money(option.input)} in / ${money(option.output)} out per 1M tokens`;
}

type AiModelSelectProps = {
  apiKeyId: string;
  provider: AiProvider;
  value: string;
  onChange: (value: string) => void;
  /** When set, an empty value means this default and a "Default" option is shown. */
  defaultModel?: string;
  label?: string;
  helperText?: string;
  disabled?: boolean;
  size?: "small" | "medium";
};

/**
 * Model dropdown for an assigned key: every model the key's account offers (plus the built-in list when that can't
 * be loaded), each with its list price.
 */
export function AiModelSelect({
  apiKeyId,
  provider,
  value,
  onChange,
  defaultModel,
  label = "Model",
  helperText,
  disabled = false,
  size,
}: AiModelSelectProps) {
  const modelsQuery = useQuery({
    queryKey: aiKeyModelsQueryKey(apiKeyId),
    queryFn: () => listAiKeyModels(apiKeyId),
    staleTime: 10 * 60_000,
    retry: false,
  });
  const builtIn = knownAiModels[provider];
  const fetched = modelsQuery.data?.models ?? [];

  // One option per model: built-in descriptions, the server's prices when available.
  const byId = new Map<string, ModelOption>();
  for (const option of builtIn) {
    byId.set(option.id, { ...option });
  }

  for (const model of fetched) {
    const known = byId.get(model.id);
    byId.set(model.id, {
      id: model.id,
      note: known?.note ?? "",
      input: model.inputPerMillion ?? known?.input ?? null,
      output: model.outputPerMillion ?? known?.output ?? null,
      priceNote: model.priceNote,
    });
  }

  if (value.length > 0 && !byId.has(value)) {
    byId.set(value, { id: value, note: "", input: null, output: null });
  }

  const recommended = builtIn.map((option) => byId.get(option.id)!).filter((option) => option.id !== defaultModel || option.id === value);
  const others = [...byId.values()]
    .filter((option) => !builtIn.some((known) => known.id === option.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  const optionFor = (id: string) => byId.get(id) ?? { id, note: "", input: null, output: null };
  const inputId = useId();

  const field = (
    <TextField
      select
      id={inputId}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      size={size}
      fullWidth
      slotProps={{
        select: {
          // "Default" is stored as an empty value; without displayEmpty the field would look blank.
          displayEmpty: Boolean(defaultModel),
          // The closed field shows the model and its price, the same for every selection.
          renderValue: (selected) => {
            const option = optionFor(selected === "" ? (defaultModel ?? "") : String(selected));
            return <ModelLabel option={option} compact />;
          },
          MenuProps: { slotProps: { paper: { sx: { maxHeight: 460 } } } },
        },
        htmlInput: label ? undefined : { "aria-label": "Model" },
      }}
      helperText={
        modelsQuery.isError
          ? "Could not load models from this key. Test it on Settings → API keys."
          : helperText
      }
    >
      {defaultModel ? (
        <MenuItem value="">
          <ModelLabel option={optionFor(defaultModel)} prefix="Default: " />
        </MenuItem>
      ) : null}
      {recommended.length > 0 ? <ListSubheader>Recommended</ListSubheader> : null}
      {recommended.map((option) => (
        <MenuItem key={option.id} value={option.id}>
          <ModelLabel option={option} />
        </MenuItem>
      ))}
      {others.length > 0 ? <ListSubheader>All other models on this key</ListSubheader> : null}
      {others.map((option) => (
        <MenuItem key={option.id} value={option.id}>
          <ModelLabel option={option} />
        </MenuItem>
      ))}
    </TextField>
  );

  // Label above the field (ADR 062 forms); an empty label renders the bare field (e.g. inside a table cell).
  return label ? (
    <LabeledControl label={label} htmlFor={inputId}>
      {field}
    </LabeledControl>
  ) : (
    field
  );
}

function ModelLabel({ option, prefix = "", compact = false }: { option: ModelOption; prefix?: string; compact?: boolean }) {
  const caption = [option.note, priceText(option)].filter((part) => part.length > 0).join(" · ");
  return (
    <Box sx={{ minWidth: 0, overflow: "hidden", display: "grid" }}>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, minWidth: 0 }}>
        <Box component="span" sx={{ whiteSpace: "nowrap", fontWeight: 550 }}>
          {prefix ? <Box component="span" sx={{ color: "text.secondary", fontWeight: 500 }}>{prefix}</Box> : null}
          {option.id}
        </Box>
        {compact ? (
          <Typography variant="caption" noWrap sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
            {priceText(option)}
          </Typography>
        ) : null}
      </Box>
      {!compact ? (
        <Typography variant="caption" sx={{ color: "text.secondary", whiteSpace: "normal", fontVariantNumeric: "tabular-nums" }}>
          {caption}
          {option.priceNote ? ` · ${option.priceNote}` : ""}
        </Typography>
      ) : null}
    </Box>
  );
}
