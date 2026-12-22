import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Coins } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  getJobFinancialBoard,
  jobFinancialQueryKey,
  updateJobFinancialDefaults,
} from "@/shared/api/financial";
import { formatRate, parseRate } from "@/features/jobApplication/financialUi";
import { errorMessage } from "@/features/jobApplication/pipelineUi";
import { refreshJobApplicationWorkspace } from "@/features/jobApplication/refreshWorkspace";
import { Field, SectionCard } from "@/ui/page";

export function JobApplicationFinancialDefaultsCard() {
  const queryClient = useQueryClient();
  const boardQuery = useQuery({
    queryKey: jobFinancialQueryKey,
    queryFn: getJobFinancialBoard,
  });
  const [applyRate, setApplyRate] = useState("");
  const [bonusRate, setBonusRate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const defaults = boardQuery.data?.defaults;
    if (!defaults) {
      return;
    }

    setApplyRate(formatRate(defaults.applyRate));
    setBonusRate(formatRate(defaults.bonusRate));
  }, [boardQuery.data?.defaults]);

  const saveMutation = useMutation({
    mutationFn: updateJobFinancialDefaults,
    onSuccess: async (result) => {
      setFormError(null);
      setSaved(true);
      setApplyRate(formatRate(result.applyRate));
      setBonusRate(formatRate(result.bonusRate));
      await refreshJobApplicationWorkspace(queryClient);
    },
    onError: (error) => {
      setSaved(false);
      setFormError(errorMessage(error));
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextApply = parseRate(applyRate);
    const nextBonus = parseRate(bonusRate);
    if (nextApply === null || nextBonus === null) {
      setSaved(false);
      setFormError("Apply rate and bonus rate must be numbers from 0 to 10000.");
      return;
    }

    saveMutation.mutate({ applyRate: nextApply, bonusRate: nextBonus });
  }

  const disabled = boardQuery.isLoading || saveMutation.isPending;
  return (
    <Box component="form" onSubmit={handleSubmit} noValidate>
      <SectionCard
        icon={<Coins size={17} />}
        title="Financial defaults"
        description="New pipeline rows start with these apply and bonus rates. Existing Financial rows keep the rates already saved on them."
        footer={
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 1.5, flexWrap: "wrap" }}>
            {saved && !formError ? (
              <Box role="status" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 13, color: "success.main", fontWeight: 550, mr: "auto" }}>
                <CircleCheck size={15} /> Default rates saved.
              </Box>
            ) : null}
            <Button type="submit" disabled={disabled} loading={saveMutation.isPending}>
              Save defaults
            </Button>
          </Box>
        }
      >
        <Box sx={{ display: "grid", gap: 2 }}>
          {formError ? <Alert severity="error">{formError}</Alert> : null}
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 220px))" } }}>
            <Field
              label="Apply rate"
              helper="Per applied row"
              value={applyRate}
              onChange={(event) => {
                setSaved(false);
                setApplyRate(event.target.value);
              }}
              disabled={disabled}
              startAdornment={<InputAdornment position="start">$</InputAdornment>}
              inputProps={{ inputMode: "decimal", step: "0.0001", min: "0" }}
            />
            <Field
              label="Bonus rate"
              helper="Per finished interview"
              value={bonusRate}
              onChange={(event) => {
                setSaved(false);
                setBonusRate(event.target.value);
              }}
              disabled={disabled}
              startAdornment={<InputAdornment position="start">$</InputAdornment>}
              inputProps={{ inputMode: "decimal", step: "0.0001", min: "0" }}
            />
          </Box>
        </Box>
      </SectionCard>
    </Box>
  );
}
