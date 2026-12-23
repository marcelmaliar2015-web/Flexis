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
import type { ReactNode } from "react";
import { postedLabel } from "@/features/automation/fetch/fetchUi";
import { WordListField } from "@/features/automation/fetch/WordListField";
import type { FetchLocationOption, FetchPresetFilters } from "@/shared/types/jobFetch";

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

export function onePerCompanyDaysValid(days: number): boolean {
  return Number.isInteger(days) && days >= 0 && days <= 365;
}

export function rememberDaysValid(days: number): boolean {
  return Number.isInteger(days) && days >= 1 && days <= 365;
}

export function presetFiltersValid(filters: FetchPresetFilters): boolean {
  return onePerCompanyDaysValid(filters.onePerCompanyDays) && rememberDaysValid(filters.rememberDays);
}

function Labeled({ label, hint }: { label: ReactNode; hint?: ReactNode }) {
  return (
    <Stack spacing={0}>
      <Typography variant="body2">{label}</Typography>
      {hint ? (
        <Typography variant="caption" color="textSecondary">
          {hint}
        </Typography>
      ) : null}
    </Stack>
  );
}

/** The full filter set of a search preset (adapted from the former jobright filter editor). */
export function PresetFiltersEditor({
  value,
  defaults,
  postedWithinOptions,
  locationOptions,
  disabled,
  onChange,
}: {
  value: FetchPresetFilters;
  defaults: FetchPresetFilters;
  postedWithinOptions: number[];
  locationOptions: FetchLocationOption[];
  disabled: boolean;
  onChange: (next: FetchPresetFilters) => void;
}) {
  function set<K extends keyof FetchPresetFilters>(key: K, next: FetchPresetFilters[K]) {
    onChange({ ...value, [key]: next });
  }

  function check(key: keyof FetchPresetFilters, label: string, hint?: string) {
    return (
      <FormControlLabel
        disabled={disabled}
        control={<Checkbox checked={value[key] as boolean} onChange={(event) => set(key, event.target.checked as never)} />}
        label={<Labeled label={label} hint={hint} />}
      />
    );
  }

  const selectedLocations = value.locations
    .map((key) => locationOptions.find((option) => option.key === key))
    .filter((option): option is FetchLocationOption => option !== undefined);
  const hasLocations = value.locations.length > 0;

  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="textSecondary">
        Every engine checks each job against these filters before adding it. Jobs that don&apos;t pass are skipped and
        counted in the run result. Words match whole words and ignore case (&quot;EU&quot; does not match
        &quot;Europe&quot;; &quot;C++&quot; and &quot;.NET&quot; work).
      </Typography>

      <Group>
        <Stack spacing={2}>
          <GroupTitle>Basic filters</GroupTitle>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ alignItems: { md: "center" } }}>
            <FormControlLabel
              disabled={disabled}
              control={<Switch checked={value.remoteOnly} onChange={(event) => set("remoteOnly", event.target.checked)} />}
              label={<Labeled label="Remote only" hint="Fully remote roles; hybrid does not count" />}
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
            <TextField
              select
              size="small"
              label="jobright order"
              value={value.sort}
              onChange={(event) => set("sort", event.target.value as FetchPresetFilters["sort"])}
              disabled={disabled}
              helperText="Only affects the jobright engine"
              sx={{ minWidth: 220 }}
            >
              <MenuItem value="recent">Most recent first</MenuItem>
              <MenuItem value="recommended">jobright Recommended</MenuItem>
            </TextField>
          </Stack>
          <WordListField
            label="Role keywords"
            helper="Himalayas, Greenhouse, Lever and Ashby: the title must contain one of these (empty = any role). jobright ignores this; your jobright filter picks roles."
            value={value.roleKeywords ?? []}
            onChange={(next) => set("roleKeywords", next)}
            disabled={disabled}
          />
          <WordListField
            label="Skip titles with these words"
            helper="Any of these words in the job title skips the job"
            value={value.excludeTitleWords}
            onChange={(next) => set("excludeTitleWords", next)}
            disabled={disabled}
          />
        </Stack>
      </Group>

      <Group>
        <Stack spacing={2}>
          <GroupTitle>Location and language</GroupTitle>
          <Autocomplete<FetchLocationOption, true>
            multiple
            options={locationOptions}
            value={selectedLocations}
            disabled={disabled}
            disableCloseOnSelect
            getOptionLabel={(option) => option.label}
            isOptionEqualToValue={(option, item) => option.key === item.key}
            groupBy={(option) => (option.kind === "region" ? "Regions" : "Countries")}
            onChange={(_event, next) => set("locations", next.map((option) => option.key))}
            renderValue={(items, getItemProps) =>
              items.map((item, index) => {
                const { key, ...itemProps } = getItemProps({ index });
                return <Chip key={key} size="small" label={item.label} {...itemProps} />;
              })
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Locations"
                placeholder={hasLocations ? "Add…" : "Any location"}
                helperText="Empty = any location. Applies to Himalayas, Greenhouse, Lever and Ashby; the jobright engine follows the location of your jobright filter."
              />
            )}
          />
          <Stack direction={{ xs: "column", md: "row" }} sx={{ flexWrap: "wrap", columnGap: 3 }}>
            <FormControlLabel
              disabled={disabled || !hasLocations}
              control={<Checkbox checked={value.acceptWorldwide} onChange={(event) => set("acceptWorldwide", event.target.checked)} />}
              label={<Labeled label="Accept worldwide jobs" hint="Remote jobs open to any country pass" />}
            />
            <FormControlLabel
              disabled={disabled || !hasLocations}
              control={
                <Checkbox
                  checked={value.acceptUnspecifiedLocation}
                  onChange={(event) => set("acceptUnspecifiedLocation", event.target.checked)}
                />
              }
              label={<Labeled label="Accept jobs with no location" hint="Remote jobs that name no country pass" />}
            />
            {check("englishOnly", "English only", "Skip postings not written in English")}
          </Stack>
        </Stack>
      </Group>

      <Group>
        <Stack spacing={1.5}>
          <GroupTitle>Visa and clearance</GroupTitle>
          <Typography variant="body2" color="textSecondary">
            jobright tags these; for the other engines Flexis reads the job description.
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} sx={{ flexWrap: "wrap", columnGap: 3 }}>
            {check("skipNoH1b", "No H1B", "The company does not sponsor visas")}
            {check("skipCitizenOnly", "U.S. citizen only")}
            {check("skipClearanceRequired", "Clearance required")}
            {check("skipWorkAuthRequired", "Work authorization required", "Off by default; set often")}
          </Stack>
          <WordListField
            label="Also skip these jobright tags"
            helper='Exact tag names as shown on jobright, for example "H1B Sponsor Likely". jobright engine only'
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
            control={<Checkbox checked={value.advancedEnabled} onChange={(event) => set("advancedEnabled", event.target.checked)} />}
            label={
              <Stack spacing={0}>
                <Typography variant="body2" sx={{ fontWeight: 650 }}>
                  Advanced auto check
                </Typography>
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
                  control={<Switch checked={value.onePerCompany} onChange={(event) => set("onePerCompany", event.target.checked)} />}
                  label={
                    <Labeled
                      label="One job per company"
                      hint="Skips a company that was added to the tab recently, and adds only one job per company in a run."
                    />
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
                    helper="When a company has several jobs in one run, the first title listed here wins; otherwise the first job found is kept"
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

      <Group>
        <Stack spacing={1.5}>
          <GroupTitle>Fetch history</GroupTitle>
          <FormControlLabel
            disabled={disabled}
            control={<Switch checked={value.rememberChecked} onChange={(event) => set("rememberChecked", event.target.checked)} />}
            label={
              <Labeled
                label="Don't re-add jobs whose rows I delete"
                hint="Jobs a feed added are remembered, so deleting a row doesn't bring the job back. Filtered-out jobs are never remembered, so filter changes are picked up."
              />
            }
          />
          <TextField
            size="small"
            type="number"
            label="Remember for (days)"
            value={Number.isNaN(value.rememberDays) ? "" : value.rememberDays}
            onChange={(event) => set("rememberDays", event.target.value === "" ? Number.NaN : Number(event.target.value))}
            disabled={disabled || !value.rememberChecked}
            error={!rememberDaysValid(value.rememberDays)}
            helperText={!rememberDaysValid(value.rememberDays) ? "Enter 1 to 365." : "Each feed keeps its own history."}
            slotProps={{ htmlInput: { min: 1, max: 365, step: 1 } }}
            sx={{ maxWidth: 260 }}
          />
        </Stack>
      </Group>

      <Box>
        <Button
          variant="text"
          size="small"
          color="inherit"
          startIcon={<RotateCcw size={14} />}
          sx={{ color: "text.secondary" }}
          disabled={disabled}
          onClick={() => onChange({ ...defaults })}
        >
          Reset filters to defaults
        </Button>
      </Box>
    </Stack>
  );
}
