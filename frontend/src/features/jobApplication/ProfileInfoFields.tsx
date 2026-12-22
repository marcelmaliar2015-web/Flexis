import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import { Eye, EyeOff } from "lucide-react";
import { useState, type ReactNode } from "react";
import { GroupLabel } from "@/features/jobApplication/jobApplicationUi";
import type { ProfileInfo } from "@/shared/types/jobCatalog";
import { Field } from "@/ui/page";

type ProfileInfoFieldsProps = {
  value: ProfileInfo;
  onChange: (value: ProfileInfo) => void;
  disabled?: boolean;
};

function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Box component="legend" sx={{ p: 0, width: "100%" }}>
        <GroupLabel>{label}</GroupLabel>
      </Box>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>{children}</Box>
    </Box>
  );
}

/** Profile info form: labels above fields, grouped into contact, application and voluntary disclosure. */
export function ProfileInfoFields({ value, onChange, disabled = false }: ProfileInfoFieldsProps) {
  const [showPassword, setShowPassword] = useState(false);
  function setField<K extends keyof ProfileInfo>(key: K, fieldValue: ProfileInfo[K]) {
    onChange({ ...value, [key]: fieldValue });
  }

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      <FieldGroup label="Contact">
        <Field label="Name" value={value.name} onChange={(event) => setField("name", event.target.value)} disabled={disabled} autoComplete="off" />
        <Field label="Mail" value={value.mail} onChange={(event) => setField("mail", event.target.value)} disabled={disabled} autoComplete="off" />
        <Field label="Phone" value={value.phone} onChange={(event) => setField("phone", event.target.value)} disabled={disabled} autoComplete="off" />
        <Field label="LinkedIn" value={value.linkedIn} onChange={(event) => setField("linkedIn", event.target.value)} disabled={disabled} autoComplete="off" />
        <Box sx={{ gridColumn: { md: "1 / -1" } }}>
          <Field
            label="Address"
            value={value.address}
            onChange={(event) => setField("address", event.target.value)}
            disabled={disabled}
            multiline
            minRows={2}
          />
        </Box>
      </FieldGroup>
      <FieldGroup label="Application">
        <Field
          label="Password"
          type={showPassword ? "text" : "password"}
          value={value.password}
          onChange={(event) => setField("password", event.target.value)}
          disabled={disabled}
          autoComplete="off"
          endAdornment={
            <InputAdornment position="end">
              <IconButton
                size="small"
                edge="end"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((current) => !current)}
                disabled={disabled}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </IconButton>
            </InputAdornment>
          }
        />
        <Field
          label="Target rate (monthly)"
          value={value.targetRateMonthly}
          onChange={(event) => setField("targetRateMonthly", event.target.value)}
          disabled={disabled}
          autoComplete="off"
        />
      </FieldGroup>
      <FieldGroup label="Voluntary disclosures">
        <Field label="Sex" value={value.sex} onChange={(event) => setField("sex", event.target.value)} disabled={disabled} autoComplete="off" />
        <Field label="Race" value={value.race} onChange={(event) => setField("race", event.target.value)} disabled={disabled} autoComplete="off" />
        <Field
          label="Veteran status"
          value={value.veteranStatus}
          onChange={(event) => setField("veteranStatus", event.target.value)}
          disabled={disabled}
          autoComplete="off"
        />
      </FieldGroup>
    </Box>
  );
}
