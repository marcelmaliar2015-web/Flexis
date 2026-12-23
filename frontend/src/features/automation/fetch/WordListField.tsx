import Autocomplete from "@mui/material/Autocomplete";
import Chip from "@mui/material/Chip";
import TextField from "@mui/material/TextField";

/** Splits typed or pasted text on commas and new lines, so a whole list can be pasted at once. */
export function splitWords(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0);
}

/** Chip input for a list of words: Enter, comma or paste adds; duplicates (ignoring case) are dropped. */
export function WordListField({
  label,
  helper,
  value,
  onChange,
  disabled,
  placeholder,
  size,
}: {
  label: string;
  helper: string;
  value: string[];
  onChange: (next: string[]) => void;
  disabled: boolean;
  placeholder?: string;
  size?: "small" | "medium";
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
      size={size}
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
