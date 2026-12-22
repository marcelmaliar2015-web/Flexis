import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { Info, RotateCcw } from "lucide-react";
import type { JobrightFilters } from "@/shared/types/jobright";

const Group = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: 12,
  padding: theme.spacing(2, 2.5),
  backgroundColor: theme.palette.background.paper,
}));

const GroupTitle = styled(Typography)(({ theme }) => ({
  fontSize: 12,
  lineHeight: "16px",
  fontWeight: 600,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: theme.palette.text.secondary,
}));

function postedLabel(hours: number): string {
  if (hours === 0) return "Any time";
  if (hours < 24) return `Last ${hours} hours`;
  if (hours === 24) return "Last 24 hours";
  const days = hours / 24;
  return days === 7 ? "Last 7 days" : `Last ${days} days`;
}

export function onePerCompanyDaysValid(days: number): boolean {
  return Number.isInteger(days) && days >= 0 && days <= 365;
}

/** Splits typed or pasted text on commas and new lines, so a whole list can be pasted at once. */
function splitWords(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0);
}

function WordListField({
  label,
  helper,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  helper: string;
  value: string[];
  onChange: (next: string[]) => void;
  disabled: boolean;
  placeholder?: string;
}) {
  function add(words: string[]) {
    const seen = new Set(value.map((word) => word.toLowerCase()));
    const next = [...value];
    for (const word of words) {
      if (!seen.has(word.toLowerCase())) {
        seen.add(word.toLowerCase());
        next.push(word);
      }
    }
    onChange(next);
  }

  return (
    <Autocomplete<string, true, false, true>
      multiple
      freeSolo
      options={[]}
      value={value}
      disabled={disabled}
      onChange={(_event, next) => {
        const words = next.flatMap((item) => splitWords(item));
        const seen = new Set<string>();
        onChange(words.filter((word) => !seen.has(word.toLowerCase()) && seen.add(word.toLowerCase())));
      }}
      renderValue={(items, getItemProps) =>
        items.map((item, index) => {
          const { key, ...itemProps } = getItemProps({ index });
          return <Chip key={key} size="small" label={item} {...itemProps} />;
        })
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={value.length === 0 ? placeholder ?? "Type a word and press Enter" : "Add…"}
          helperText={`${helper}${value.length > 0 ? ` · ${value.length} entr${value.length === 1 ? "y" : "ies"}` : ""}`}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            if (/[,\n]/.test(text)) {
              event.preventDefault();
              add(splitWords(text));
            }
          }}
          onBlur={(event) => {
            const text = (event.target as HTMLInputElement).value;
            if (text.trim().length > 0) {
              add(splitWords(text));
            }
          }}
        />
      )}
    />
  );
}

export function JobrightFiltersSection({
  value,
  defaults,
  postedWithinOptions,
  disabled,
  onChange,
}: {
  value: JobrightFilters;
  defaults: JobrightFilters;
  postedWithinOptions: number[];
  disabled: boolean;
  onChange: (next: JobrightFilters) => void;
}) {
  function set<K extends keyof JobrightFilters>(key: K, next: JobrightFilters[K]) {
    onChange({ ...value, [key]: next });
  }

  function check(key: keyof JobrightFilters, label: string, hint?: string) {
    return (
      <FormControlLabel
        disabled={disabled}
        control={<Checkbox checked={value[key] as boolean} onChange={(event) => set(key, event.target.checked as never)} />}
        label={
          <Stack spacing={0}>
            <Typography variant="body2">{label}</Typography>
            {hint ? (
              <Typography variant="caption" color="textSecondary">
                {hint}
              </Typography>
            ) : null}
          </Stack>
        }
      />
    );
  }

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="textSecondary">
        Flexis checks every job against these filters before adding it. Jobs that don't pass are skipped and counted in
        the run result. Words match whole words and ignore case ("EU" does not match "Europe"; "C++" and ".NET" work).
      </Typography>

      <Group>
        <Stack spacing={2}>
          <GroupTitle>Basic filters</GroupTitle>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ alignItems: { md: "center" } }}>
            <FormControlLabel
              disabled={disabled}
              control={<Switch checked={value.remoteOnly} onChange={(event) => set("remoteOnly", event.target.checked)} />}
              label="Remote only"
            />
            <TextField
              select
              size="small"
              label="Posted within"
              value={value.postedWithinHours}
              onChange={(event) => set("postedWithinHours", Number(event.target.value))}
              disabled={disabled}
              sx={{ minWidth: 180 }}
            >
              {postedWithinOptions.map((hours) => (
                <MenuItem key={hours} value={hours}>
                  {postedLabel(hours)}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          <WordListField
            label="Skip titles with these words"
            helper="Any of these words in the job title skips the job"
            value={value.excludeTitleWords}
            onChange={(next) => set("excludeTitleWords", next)}
            disabled={disabled}
          />
          <Stack spacing={0.5}>
            <Typography variant="body2" sx={{ fontWeight: 550 }}>
              Skip jobs that jobright marks as
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} sx={{ flexWrap: "wrap", columnGap: 3 }}>
              {check("skipNoH1b", "No H1B", "The company does not sponsor H1B")}
              {check("skipCitizenOnly", "U.S. citizen only")}
              {check("skipClearanceRequired", "Clearance required")}
              {check("skipWorkAuthRequired", "Work authorization required", "Off by default; jobright sets it often")}
            </Stack>
          </Stack>
          <WordListField
            label="Also skip these jobright tags"
            helper='Exact tag names as shown on jobright, for example "H1B Sponsor Likely"'
            value={value.skipTags}
            onChange={(next) => set("skipTags", next)}
            disabled={disabled}
            placeholder="Optional"
          />
        </Stack>
      </Group>

      <Group>
        <Stack spacing={1.5}>
          <FormControlLabel
            disabled={disabled}
            control={
              <Checkbox
                checked={value.advancedEnabled}
                onChange={(event) => set("advancedEnabled", event.target.checked)}
              />
            }
            label={
              <Stack spacing={0}>
                <Typography variant="body2" sx={{ fontWeight: 650 }}>Advanced auto check</Typography>
                <Typography variant="caption" color="textSecondary">
                  Extra checks on the title, JD, company and link, and at most one job per company.
                </Typography>
              </Stack>
            }
          />
          <Collapse in={value.advancedEnabled} unmountOnExit>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <WordListField
                label="Title must include one of"
                helper="Leave empty to allow every role. Otherwise the title needs at least one of these words"
                value={value.includeTitleWords}
                onChange={(next) => set("includeTitleWords", next)}
                disabled={disabled}
                placeholder="Empty = all roles"
              />
              <WordListField
                label="Skip if the JD contains"
                helper="Checked against the whole JD text, including benefits"
                value={value.excludeJdWords}
                onChange={(next) => set("excludeJdWords", next)}
                disabled={disabled}
              />
              <WordListField
                label="Skip these companies"
                helper="Exact company name, ignoring case and extra spaces"
                value={value.excludeCompanies}
                onChange={(next) => set("excludeCompanies", next)}
                disabled={disabled}
                placeholder="Optional"
              />
              <WordListField
                label="Skip when the link goes to"
                helper="Sites that are not the company's own apply page (subdomains included)"
                value={value.excludeLinkSites}
                onChange={(next) => set("excludeLinkSites", next)}
                disabled={disabled}
              />
              <Stack spacing={1}>
                <FormControlLabel
                  disabled={disabled}
                  control={
                    <Switch
                      checked={value.onePerCompany}
                      onChange={(event) => set("onePerCompany", event.target.checked)}
                    />
                  }
                  label={
                    <Stack spacing={0}>
                      <Typography variant="body2">One job per company</Typography>
                      <Typography variant="caption" color="textSecondary">
                        Skips a company that was added to the tab recently, and adds only one job per company in a run.
                      </Typography>
                    </Stack>
                  }
                />
                {value.onePerCompany ? (
                  <TextField
                    size="small"
                    type="number"
                    label="Within the last (days)"
                    value={Number.isNaN(value.onePerCompanyDays) ? "" : value.onePerCompanyDays}
                    onChange={(event) => set("onePerCompanyDays", event.target.value === "" ? Number.NaN : Number(event.target.value))}
                    disabled={disabled}
                    error={!onePerCompanyDaysValid(value.onePerCompanyDays)}
                    slotProps={{ htmlInput: { min: 0, max: 365, step: 1 } }}
                    sx={{ maxWidth: 260 }}
                    helperText={
                      !onePerCompanyDaysValid(value.onePerCompanyDays)
                        ? "Enter 0 to 365."
                        : value.onePerCompanyDays === 0
                          ? "0 = any time: a company already in the tab is always skipped."
                          : `A company added in the last ${value.onePerCompanyDays} day${value.onePerCompanyDays === 1 ? "" : "s"} is skipped; older rows don't count.`
                    }
                  />
                ) : null}
                {value.onePerCompany ? (
                  <WordListField
                    label="Preferred titles (in order)"
                    helper="When a company has several jobs in one run, the first title listed here wins; otherwise jobright's best match is kept"
                    value={value.preferredTitles}
                    onChange={(next) => set("preferredTitles", next)}
                    disabled={disabled}
                    placeholder="Optional"
                  />
                ) : null}
              </Stack>
              <Alert severity="info" icon={<Info size={18} />}>
                The advanced check only decides which new jobs are added. It never deletes or changes rows already in
                your sheet.
              </Alert>
            </Stack>
          </Collapse>
        </Stack>
      </Group>

      <Box>
        <Button variant="text" size="small" color="inherit" startIcon={<RotateCcw size={14} />} sx={{ color: "text.secondary" }} disabled={disabled} onClick={() =>
            // Order and fetch history are fetch settings (Automation → Sources), so a reset keeps them.
            onChange({
              ...defaults,
              sort: value.sort,
              catchUpShortfall: value.catchUpShortfall,
              rememberChecked: value.rememberChecked,
              rememberDays: value.rememberDays,
            })
          }>
          Reset filters to defaults
        </Button>
      </Box>
    </Stack>
  );
}
