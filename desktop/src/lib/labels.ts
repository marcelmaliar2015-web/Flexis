// Consistent label colors: well-known labels get fixed colors, others a stable hash-based one.
import { tokens } from "@fluentui/react-components";

export interface LabelColor {
  bg: string;
  fg: string;
  border: string;
}

const palette = (name: string): LabelColor => ({
  bg: (tokens as Record<string, string>)[`colorPalette${name}Background2`],
  fg: (tokens as Record<string, string>)[`colorPalette${name}Foreground2`],
  border: (tokens as Record<string, string>)[`colorPalette${name}BorderActive`],
});

const FIXED: Record<string, string> = {
  schedule: "Blue",
  availability: "Green",
  meeting: "Purple",
  urgent: "Red",
  "need-action": "Marigold",
  invoice: "Pumpkin",
  newsletter: "Steel",
};

const ROTATION = ["Teal", "Berry", "Pumpkin", "Lavender", "Cornflower", "Seafoam", "Plum", "Gold", "Brown"];

export function labelColor(slug: string): LabelColor {
  const fixed = FIXED[slug.toLowerCase()];
  if (fixed) return palette(fixed);
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return palette(ROTATION[h % ROTATION.length]);
}

export function labelDisplayName(slug: string, name?: string | null): string {
  if (name) return name;
  return slug.charAt(0).toUpperCase() + slug.slice(1).replace(/[-_]/g, " ");
}
