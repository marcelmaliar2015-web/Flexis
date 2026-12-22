import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import type { ReactNode } from "react";
import { useAssistantTokens } from "@/features/assistant/theme";

/**
 * Safe markdown subset for answers (ADR 062): paragraphs, "- "/"1. " lists, **bold**, *italic*, `code` and [n] citations.
 * Text is rendered as React text nodes only: no raw HTML, no links, no images.
 */
export function AnswerMarkdown({
  text,
  maxRef,
  onCite,
  caret = false,
}: {
  text: string;
  /** Highest card number in this answer; [n] above it stays plain text. */
  maxRef: number;
  onCite: (ref: number) => void;
  caret?: boolean;
}) {
  const blocks = parseBlocks(text);
  return (
    <Box sx={{ display: "grid", gap: 1, fontSize: 14, lineHeight: "21px", wordBreak: "break-word" }}>
      {blocks.map((block, index) => {
        const last = index === blocks.length - 1;
        const tail = caret && last ? <Caret /> : null;
        if (block.kind === "list") {
          return (
            <Box
              key={index}
              component={block.ordered ? "ol" : "ul"}
              sx={{ m: 0, pl: 2.5, display: "grid", gap: 0.5, "& li::marker": { color: "text.secondary" } }}
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  {inline(item, maxRef, onCite)}
                  {tail && itemIndex === block.items.length - 1 ? tail : null}
                </li>
              ))}
            </Box>
          );
        }
        return (
          <Box key={index} component="p" sx={{ m: 0 }}>
            {inline(block.text, maxRef, onCite)}
            {tail}
          </Box>
        );
      })}
      {blocks.length === 0 && caret ? (
        <Box component="p" sx={{ m: 0 }}>
          <Caret />
        </Box>
      ) : null}
    </Box>
  );
}

type Block = { kind: "paragraph"; text: string } | { kind: "list"; ordered: boolean; items: string[] };

export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push({ kind: "list", ...list });
      list = null;
    }
  };

  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d{1,2}[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]);
    } else if (line.length === 0) {
      flushParagraph();
      flushList();
    } else {
      // Headings are not part of the subset: show them as a bold line.
      const heading = /^#{1,6}\s+(.*)$/.exec(line);
      flushList();
      paragraph.push(heading ? `**${heading[1]}**` : line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

const inlinePattern = /(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|`[^`]+`|\[\d{1,2}\])/g;

function inline(text: string, maxRef: number, onCite: (ref: number) => void): ReactNode[] {
  const parts = text.split(inlinePattern);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2 && !part.startsWith("**")) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <InlineCode key={index}>{part.slice(1, -1)}</InlineCode>;
    }
    const cite = /^\[(\d{1,2})\]$/.exec(part);
    if (cite) {
      const ref = Number(cite[1]);
      if (ref >= 1 && ref <= maxRef) {
        return <Citation key={index} refNumber={ref} onClick={() => onCite(ref)} />;
      }
    }
    // Stray markdown markers left by an unfinished stream are shown as typed.
    return part;
  });
}

function InlineCode({ children }: { children: ReactNode }) {
  const t = useAssistantTokens();
  return (
    <Box
      component="code"
      sx={{
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "0.86em",
        px: "5px",
        py: "1px",
        borderRadius: "5px",
        bgcolor: t.subtle,
        border: `1px solid ${t.divider}`,
        color: t.text,
      }}
    >
      {children}
    </Box>
  );
}

function Citation({ refNumber, onClick }: { refNumber: number; onClick: () => void }) {
  const t = useAssistantTokens();
  return (
    <ButtonBase
      onClick={onClick}
      aria-label={`Show result ${refNumber}`}
      sx={{
        mx: "2px",
        minWidth: 18,
        height: 18,
        px: "4px",
        verticalAlign: "1px",
        borderRadius: "5px",
        fontFamily: "inherit",
        fontSize: 11,
        fontWeight: 700,
        fontVariantNumeric: "tabular-nums",
        color: t.primaryStrong,
        bgcolor: t.primarySoft,
        transition: "background-color 80ms linear, color 80ms linear",
        "&:hover": { bgcolor: t.primary, color: "#fff" },
        "&.Mui-focusVisible": { outline: `2px solid ${t.focusRing}`, outlineOffset: 1 },
      }}
    >
      {refNumber}
    </ButtonBase>
  );
}

function Caret() {
  const t = useAssistantTokens();
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        display: "inline-block",
        width: "2px",
        height: "1.05em",
        ml: "2px",
        verticalAlign: "-2px",
        borderRadius: "1px",
        bgcolor: t.primary,
        animation: "assistantCaret 1s steps(1) infinite",
        "@keyframes assistantCaret": { "0%, 50%": { opacity: 1 }, "50.01%, 100%": { opacity: 0 } },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    />
  );
}
