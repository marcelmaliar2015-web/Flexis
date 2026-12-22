import Box from "@mui/material/Box";
import FormLabel from "@mui/material/FormLabel";
import OutlinedInput, { type OutlinedInputProps } from "@mui/material/OutlinedInput";
import { AnimatePresence, motion } from "motion/react";
import { useId, type ReactNode } from "react";
import { transition } from "@/ui/motion";

export type FieldProps = Omit<OutlinedInputProps, "error"> & {
  label: ReactNode;
  /** Helper text below the field. */
  helper?: ReactNode;
  /** Inline validation message: height-animates in, never shifts other fields abruptly. */
  error?: ReactNode;
  /** Right side of the label row (e.g. "Forgot password?"). */
  labelAction?: ReactNode;
};

/** Form field with the label above and helper/validation text below (ADR 062 forms). */
export function Field({ label, helper, error, labelAction, id, fullWidth = true, inputProps, ...input }: FieldProps) {
  const generated = useId();
  const inputId = id ?? `field-${generated}`;
  const messageId = `${inputId}-message`;
  return (
    <Box sx={{ display: "grid", gap: "6px", width: fullWidth ? "100%" : undefined }}>
      <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
        <FormLabel htmlFor={inputId} error={Boolean(error)} sx={{ "&.Mui-error": { color: "text.primary" } }}>
          {label}
        </FormLabel>
        {labelAction}
      </Box>
      <OutlinedInput
        id={inputId}
        fullWidth={fullWidth}
        error={Boolean(error)}
        inputProps={{ "aria-describedby": error || helper ? messageId : undefined, "aria-invalid": error ? true : undefined, ...inputProps }}
        {...input}
      />
      <AnimatePresence initial={false}>
        {error || helper ? (
          <motion.div
            key={error ? "error" : "helper"}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: transition.base }}
            exit={{ height: 0, opacity: 0, transition: transition.exitFast }}
            style={{ overflow: "hidden" }}
          >
            <Box id={messageId} sx={{ fontSize: 12.5, lineHeight: "16px", color: error ? "error.main" : "text.secondary" }}>
              {error ?? helper}
            </Box>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Box>
  );
}
