import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Compass,
  Copy,
  FileText,
  Inbox,
  LayoutGrid,
  LifeBuoy,
  ListTree,
  Mail,
  ReceiptText,
  ScrollText,
  Workflow,
  type LucideIcon,
  CalendarDays,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react";
import { helpTabItems, type HelpTabValue } from "@/features/help/helpTabs";
import { cssTransition, transition } from "@/ui/motion";
import { monoFamily } from "@/ui/theme/tokens";

export const googleRedirectUri = "http://localhost:5080/api/google/connections/callback";

export const outlookRedirectUri =
  "http://localhost:5080/api/mail-check/mailbox/outlook/callback";

export const redirectUri = googleRedirectUri;

/** Icon per guide, used by the tabs and the Overview guide cards. */
export const helpTabIcons: Record<HelpTabValue, LucideIcon> = {
  overview: LayoutGrid,
  using: Compass,
  google: FileText,
  microsoft: Inbox,
  operations: Workflow,
  financial: ReceiptText,
  calendar: CalendarDays,
  logs: ScrollText,
  mailCheck: Mail,
  problems: LifeBuoy,
};

/** Readable measure for running text in articles. */
const MEASURE = "72ch";

export function copyText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value);
  }

  return new Promise((resolve, reject) => {
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (copied) {
      resolve();
      return;
    }

    reject(new Error("Copy failed."));
  });
}

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" sx={{ overflowWrap: "anywhere" }}>
      {children}
      <ArrowUpRight size={13} aria-hidden style={{ marginLeft: 2, verticalAlign: "-1px" }} />
      <Box component="span" sx={visuallyHidden}>
        {" "}
        (opens in a new tab)
      </Box>
    </Link>
  );
}

const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

/** Mono value with a copy button; the icon morphs to a check for 1.2 s after copying. */
export function RedirectUriBlock({ uri = googleRedirectUri }: { uri?: string }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        p: "6px 6px 6px 14px",
        borderRadius: "10px",
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: theme.palette.surface.subtle,
        maxWidth: MEASURE,
      }}
    >
      <Box component="code" sx={{ flex: 1, minWidth: 0, fontFamily: monoFamily, fontSize: 13, color: "text.primary", overflowWrap: "anywhere" }}>
        {uri}
      </Box>
      <Button
        variant="outlined"
        size="small"
        aria-live="polite"
        onClick={() => {
          void copyText(uri).then(() => {
            setCopied(true);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setCopied(false), 1200);
          });
        }}
        startIcon={copied ? <Check size={15} /> : <Copy size={15} />}
        sx={{ flexShrink: 0, bgcolor: "background.paper", minWidth: 104 }}
      >
        {copied ? "Copied" : "Copy URL"}
      </Button>
    </Box>
  );
}

/** Inline mono chip for IDs, scopes and code. */
export function Mono({ children }: { children: ReactNode }) {
  return (
    <Box component="code" className="help-mono">
      {children}
    </Box>
  );
}

const ArticleContext = createContext<string>("help");
const BareContext = createContext(false);

/** Renders the articles inside without a table of contents (search results). */
export function BareArticles({ children }: { children: ReactNode }) {
  return <BareContext.Provider value>{children}</BareContext.Provider>;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&apos;|'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Splits "3. Branding" into a step number and title. */
function splitStep(title: string): { step: string | null; text: string } {
  const match = /^(\d+)\.\s+(.*)$/.exec(title);
  return match ? { step: match[1], text: match[2] } : { step: null, text: title };
}

/** Lead of an article: title (h2) and a one-paragraph summary. */
export function ArticleIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Box data-help-intro sx={{ pb: 1 }}>
      <Typography component="h2" sx={{ fontSize: 22, lineHeight: "30px", fontWeight: 700, letterSpacing: "-0.2px", m: 0 }}>
        {title}
      </Typography>
      {children ? (
        <Typography component="div" sx={{ mt: 1, fontSize: 15, lineHeight: "24px", color: "text.secondary", maxWidth: MEASURE }}>
          {children}
        </Typography>
      ) : null}
    </Box>
  );
}

/** One article section: an anchor target for the table of contents. Numbered titles render as steps. */
export function HelpSection({ title, children }: { title: string; children?: ReactNode }) {
  const theme = useTheme();
  const articleId = useContext(ArticleContext);
  const { step, text } = splitStep(title);
  const id = `${articleId}-${slugify(title)}`;
  return (
    <Box
      component="section"
      id={id}
      data-help-section
      data-title={title}
      aria-labelledby={`${id}-title`}
      sx={{ scrollMarginTop: 88, pt: 3.5, borderTop: `1px solid ${theme.palette.divider}`, display: "grid", gap: 1.75, minWidth: 0 }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
        {step ? (
          <Box
            aria-hidden
            sx={{
              width: 26,
              height: 26,
              borderRadius: "8px",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
              fontSize: 13,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              color: "primary.main",
              bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.16 : 0.1),
            }}
          >
            {step}
          </Box>
        ) : null}
        <Typography id={`${id}-title`} variant="sectionTitle" component="h3" sx={{ m: 0, fontSize: 17, lineHeight: "26px" }}>
          {step ? (
            <Box component="span" sx={visuallyHidden}>
              Step {step}:{" "}
            </Box>
          ) : null}
          {text}
        </Typography>
      </Box>
      {children}
    </Box>
  );
}

/** Sub-heading inside a section (h4). */
export function HelpSubheading({ children }: { children: ReactNode }) {
  return (
    <Typography component="h4" sx={{ m: 0, mt: 0.5, fontSize: 12, lineHeight: "16px", fontWeight: 650, letterSpacing: "0.6px", textTransform: "uppercase", color: "text.secondary" }}>
      {children}
    </Typography>
  );
}

type TocItem = { id: string; title: string };

/** Smooth scroll that respects reduced motion; keeps the anchor in view under the sticky top bar. */
function scrollToSection(id: string, reduced: boolean) {
  const element = document.getElementById(id);
  if (!element) return;
  element.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  const heading = element.querySelector<HTMLElement>("h3");
  if (heading) {
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }
}

function useArticleToc(container: RefObject<HTMLElement | null>, enabled: boolean) {
  const [items, setItems] = useState<TocItem[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const sections = Array.from(root.querySelectorAll<HTMLElement>("[data-help-section]"));
    setItems(sections.map((section) => ({ id: section.id, title: section.dataset.title ?? "" })));
  }, [container]);

  useEffect(() => {
    const root = container.current;
    if (!root || !enabled || typeof IntersectionObserver === "undefined") return undefined;
    const sections = Array.from(root.querySelectorAll<HTMLElement>("[data-help-section]"));
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.set(entry.target.id, entry.boundingClientRect.top);
          else visible.delete(entry.target.id);
        }
        if (visible.size > 0) {
          const first = sections.find((section) => visible.has(section.id));
          if (first) setActive(first.id);
        }
      },
      { rootMargin: "-72px 0px -60% 0px", threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [container, enabled, items]);

  return { items, active, setActive };
}

function TocList({ items, active, onSelect }: { items: TocItem[]; active: string | null; onSelect: (id: string) => void }) {
  const theme = useTheme();
  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, borderLeft: `1px solid ${theme.palette.divider}` }}>
      {items.map((item) => {
        const current = item.id === active;
        return (
          <li key={item.id}>
            <Box
              component="a"
              href={`#${item.id}`}
              aria-current={current ? "location" : undefined}
              onClick={(event: ReactMouseEvent) => {
                event.preventDefault();
                onSelect(item.id);
              }}
              sx={{
                display: "block",
                ml: "-1px",
                py: "5px",
                pl: 1.5,
                pr: 1,
                fontSize: 13,
                lineHeight: "18px",
                textDecoration: "none",
                borderLeft: "2px solid",
                borderColor: current ? "primary.main" : "transparent",
                color: current ? "primary.main" : "text.secondary",
                fontWeight: current ? 600 : 450,
                borderRadius: "0 6px 6px 0",
                transition: cssTransition("fast", "color", "border-color", "background-color"),
                "&:hover": { color: "text.primary", bgcolor: theme.palette.surface.subtle },
                "&:focus-visible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
              }}
            >
              {item.title}
            </Box>
          </li>
        );
      })}
    </Box>
  );
}

/** Compact, collapsible "On this page" list shown above the article below lg. */
function CompactToc({ items, onSelect }: { items: TocItem[]; onSelect: (id: string) => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  if (items.length < 2) return null;
  return (
    <Box sx={{ display: { xs: "block", lg: "none" }, mb: 2.5, border: `1px solid ${theme.palette.divider}`, borderRadius: "10px", bgcolor: theme.palette.surface.subtle }}>
      <ButtonBase
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        sx={{ width: "100%", justifyContent: "space-between", px: 1.75, py: 1.25, borderRadius: "10px", fontSize: 13, fontWeight: 600, color: "text.primary" }}
      >
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
          <ListTree size={15} aria-hidden /> On this page
          <Box component="span" sx={{ color: "text.secondary", fontWeight: 500 }}>
            · {items.length} sections
          </Box>
        </Box>
        <ChevronDown size={16} aria-hidden style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 200ms cubic-bezier(.2,.8,.2,1)" }} />
      </ButtonBase>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: transition.base }}
            exit={{ height: 0, opacity: 0, transition: transition.exitBase }}
            style={{ overflow: "hidden" }}
          >
            <Box sx={{ px: 1.75, pb: 1.5 }}>
              <TocList
                items={items}
                active={null}
                onSelect={(id) => {
                  setOpen(false);
                  onSelect(id);
                }}
              />
            </Box>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Box>
  );
}

/**
 * Article layout: one readable sheet with the sections, plus a sticky table of contents on wide screens
 * (active section highlighted) and a compact "On this page" list below lg. Inside <BareArticles> the TOC is dropped (search results).
 */
export function HelpArticle({ id, children }: { id: HelpTabValue; children: ReactNode }) {
  const theme = useTheme();
  const bare = useContext(BareContext);
  const reduced = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const { items, active, setActive } = useArticleToc(ref, !bare);

  function select(target: string) {
    setActive(target);
    scrollToSection(target, reduced);
  }

  const sheet = (
    <Box
      ref={ref}
      data-help-article={id}
      component="article"
      sx={{
        minWidth: 0,
        bgcolor: "background.paper",
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: "12px",
        px: { xs: 2.5, sm: 4, md: 5 },
        py: { xs: 3, md: 4 },
        display: "grid",
        gap: 3.5,
        fontSize: 15,
        lineHeight: "24px",
        // Running text: readable measure and size.
        "& .MuiTypography-body2": { fontSize: 15, lineHeight: "24px", maxWidth: MEASURE },
        "& p.MuiTypography-body2, & span.MuiTypography-body2": { maxWidth: MEASURE },
        // Definition-style lists (term + explanation) and plain bullets.
        "& .MuiList-root": { display: "grid", gap: 1.25, maxWidth: MEASURE },
        "& .MuiListItem-root": { display: "block", position: "relative", py: 0, pl: "18px" },
        "& .MuiListItem-root::before": {
          content: '""',
          position: "absolute",
          left: 2,
          top: 10,
          width: 6,
          height: 6,
          borderRadius: "50%",
          bgcolor: alpha(theme.palette.primary.main, 0.55),
        },
        "& .MuiListItemText-root": { m: 0 },
        "& .MuiListItemText-primary": { fontSize: 15, lineHeight: "24px", fontWeight: 600, color: "text.primary" },
        "& .MuiListItemText-primary .MuiTypography-body2": { fontWeight: 400 },
        "& .MuiListItemText-secondary": { fontSize: 14.5, lineHeight: "23px", color: "text.secondary", mt: "2px" },
        // Tables in a bordered frame with a quiet header.
        "& .MuiTableContainer-root": { border: `1px solid ${theme.palette.divider}`, borderRadius: "10px", overflowX: "auto" },
        "& .MuiTable-root": { minWidth: 520 },
        "& .MuiTableCell-root": { fontSize: 13.5, lineHeight: "20px", verticalAlign: "top", py: 1.25, overflowWrap: "anywhere" },
        "& .MuiTableCell-head": { fontSize: 12, fontWeight: 650, letterSpacing: "0.3px", color: "text.secondary", bgcolor: theme.palette.surface.subtle, whiteSpace: "nowrap" },
        "& .MuiTableBody-root .MuiTableRow-root:last-of-type .MuiTableCell-root": { borderBottom: 0 },
        "& .MuiTableBody-root .MuiTableCell-root:first-of-type": { fontWeight: 600, color: "text.primary" },
        // Callouts.
        "& .MuiAlert-root": { maxWidth: MEASURE, fontSize: 14, lineHeight: "22px" },
        // Inline mono chips.
        "& .help-mono, & code:not([class])": {
          fontFamily: monoFamily,
          fontSize: "0.86em",
          px: "6px",
          py: "1px",
          borderRadius: "6px",
          bgcolor: theme.palette.surface.subtle,
          border: `1px solid ${theme.palette.divider}`,
          overflowWrap: "anywhere",
        },
        "& .MuiLink-root": { fontWeight: 550 },
      }}
    >
      {children}
    </Box>
  );

  return (
    <ArticleContext.Provider value={id}>
      {bare ? (
        sheet
      ) : (
        <Box sx={{ display: "grid", gap: 4, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 232px" }, alignItems: "start" }}>
          <Box sx={{ minWidth: 0 }}>
            <CompactToc items={items} onSelect={select} />
            {sheet}
          </Box>
          {items.length > 1 ? (
            <Box component="nav" aria-label="On this page" sx={{ display: { xs: "none", lg: "block" }, position: "sticky", top: 88, maxHeight: "calc(100vh - 112px)", overflowY: "auto", pb: 2 }}>
              <Typography variant="overline" component="div" sx={{ color: "text.secondary", mb: 1.25, display: "flex", alignItems: "center", gap: 0.75 }}>
                <ListTree size={14} aria-hidden /> On this page
              </Typography>
              <TocList items={items} active={active ?? items[0]?.id ?? null} onSelect={select} />
            </Box>
          ) : null}
        </Box>
      )}
    </ArticleContext.Provider>
  );
}

/** Overview: one card per topic guide (icon, title, summary); opens that guide's tab. */
export function GuideCards({ onOpenTab }: { onOpenTab: (tab: HelpTabValue) => void }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } }}>
      {helpTabItems
        .filter((item) => item.value !== "overview")
        .map((item) => {
          const Icon = helpTabIcons[item.value];
          return (
            <li key={item.value}>
              <ButtonBase
                onClick={() => onOpenTab(item.value)}
                aria-label={`Open ${item.label}`}
                sx={{
                  width: "100%",
                  height: "100%",
                  textAlign: "left",
                  alignItems: "flex-start",
                  justifyContent: "flex-start",
                  gap: 1.5,
                  p: "14px 16px",
                  borderRadius: "12px",
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: "background.paper",
                  transition: cssTransition("fast", "border-color", "background-color", "box-shadow"),
                  "&:hover": { borderColor: alpha(theme.palette.primary.main, 0.45), bgcolor: alpha(theme.palette.primary.main, dark ? 0.06 : 0.03) },
                  "&:hover .guide-arrow": { opacity: 1, transform: "translate(0, 0)" },
                  "&.Mui-focusVisible": { boxShadow: `0 0 0 3px ${theme.palette.surface.focusRing}` },
                }}
              >
                <Box sx={{ width: 32, height: 32, borderRadius: "8px", display: "grid", placeItems: "center", flexShrink: 0, color: "primary.main", bgcolor: alpha(theme.palette.primary.main, dark ? 0.16 : 0.08) }}>
                  <Icon size={17} aria-hidden />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ fontSize: 14, lineHeight: "20px", fontWeight: 650, color: "text.primary" }}>{item.label}</Box>
                  <Box sx={{ fontSize: 13, lineHeight: "19px", color: "text.secondary", mt: "2px" }}>{item.summary}</Box>
                </Box>
                <Box className="guide-arrow" aria-hidden sx={{ color: "primary.main", opacity: 0, transform: "translate(-3px, 3px)", transition: cssTransition("fast", "opacity", "transform"), mt: "2px" }}>
                  <ArrowUpRight size={16} />
                </Box>
              </ButtonBase>
            </li>
          );
        })}
    </Box>
  );
}
