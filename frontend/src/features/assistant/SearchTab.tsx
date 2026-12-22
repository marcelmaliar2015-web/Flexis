import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import InputBase from "@mui/material/InputBase";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, Clock, CornerDownLeft, ExternalLink, Hash, Link2, Search, SearchX, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { staggerDelay, transition, useMotionSafe } from "@/ui/motion";
import { FilterChips } from "@/features/assistant/FilterChips";
import { JobCard } from "@/features/assistant/JobCard";
import { Kbd } from "@/features/assistant/Kbd";
import { isHttpUrl, modKey } from "@/features/assistant/format";
import { forgetSearches, recentJobs, recentSearches, rememberJob, rememberSearch } from "@/features/assistant/recent";
import { askInstead, setSearchFilters, setSearchQuery, useAssistantState } from "@/features/assistant/store";
import { useAssistantTokens } from "@/features/assistant/theme";
import { useAssistantSearch } from "@/features/assistant/useAssistantSearch";
import type { AssistantJobHit, AssistantQuery } from "@/features/assistant/types";

const examples = ["FX-00123", "company:acme status:applied", "senior backend", "boards.greenhouse.io/…"];

export function SearchTab() {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  const query = useAssistantState((state) => state.search.query);
  const filters = useAssistantState((state) => state.search.filters);
  const focusNonce = useAssistantState((state) => state.focusNonce);
  const open = useAssistantState((state) => state.open);
  const [reload, setReload] = useState(0);
  const search = useAssistantSearch(query, filters, reload);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const items = search.idle ? [] : search.result?.items ?? [];
  const hasFilters = Boolean(filters.profile || filters.status || filters.source);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [focusNonce, open]);

  useEffect(() => {
    setSelected(0);
  }, [search.resultKey]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const openJob = (job: AssistantJobHit) => {
    rememberSearch(query);
    rememberJob(job);
    const url = isHttpUrl(job.link) ? job.link : isHttpUrl(job.spreadsheetUrl) ? job.spreadsheetUrl : null;
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && items.length > 0) {
      event.preventDefault();
      setSelected((index) => Math.min(items.length - 1, index + 1));
    } else if (event.key === "ArrowUp" && items.length > 0) {
      event.preventDefault();
      setSelected((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const job = items[selected];
      if (job) {
        openJob(job);
      } else if (query.trim()) {
        rememberSearch(query);
      }
    }
  };

  const activeId = items[selected] ? `assistant-search-option-${selected}` : undefined;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <Box sx={{ px: 2, pt: 2, pb: 1.5, display: "grid", gap: 1.25 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            height: 44,
            px: 1.5,
            borderRadius: `${t.radius.control + 2}px`,
            border: `1px solid ${t.divider}`,
            bgcolor: t.subtle,
            transition: "border-color 140ms, box-shadow 140ms, background-color 140ms",
            "&:focus-within": { borderColor: t.primary, boxShadow: `0 0 0 3px ${t.primarySoft}`, bgcolor: t.paper },
          }}
        >
          <Search size={18} color={t.textTertiary} aria-hidden />
          <InputBase
            inputRef={inputRef}
            value={query}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Company, position, job ID (FX-00123), link…"
            inputProps={{
              "aria-label": "Search jobs",
              role: "combobox",
              "aria-expanded": items.length > 0,
              "aria-controls": "assistant-search-results",
              "aria-activedescendant": activeId,
              "aria-autocomplete": "list",
              spellCheck: false,
              autoComplete: "off",
            }}
            sx={{ flex: 1, fontSize: 14.5, color: t.text, "& input::placeholder": { color: t.textTertiary, opacity: 1 } }}
          />
          <QueryKindBadge query={search.result && search.resultKey.includes(JSON.stringify(query.trim())) ? search.result.query : null} />
          {query ? (
            <ButtonBase
              aria-label="Clear search"
              onClick={() => {
                setSearchQuery("");
                inputRef.current?.focus();
              }}
              sx={{ width: 24, height: 24, borderRadius: "50%", color: t.textTertiary, "&:hover": { bgcolor: t.divider, color: t.text } }}
            >
              <X size={14} />
            </ButtonBase>
          ) : null}
        </Box>
        <FilterChips filters={filters} />
      </Box>

      <Box sx={{ position: "relative", height: 2, mx: 2 }}>
        {search.loading ? (
          <LinearProgress aria-label="Searching" sx={{ height: 2, borderRadius: 1, bgcolor: "transparent", "& .MuiLinearProgress-bar": { bgcolor: t.primary } }} />
        ) : (
          <Box sx={{ height: 1, bgcolor: t.divider, mt: "1px" }} />
        )}
      </Box>

      <Box
        ref={listRef}
        id="assistant-search-results"
        role="listbox"
        aria-label="Search results"
        aria-busy={search.loading}
        sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: 2, pt: 1.5, pb: 2, scrollbarGutter: "stable" }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {search.idle ? (
            <Fade key="idle" reduced={reduced}>
              <IdleState onPick={(value) => setSearchQuery(value)} />
            </Fade>
          ) : search.error && !search.result ? (
            <Fade key="error" reduced={reduced}>
              <Notice
                icon={<CircleAlert size={22} />}
                tone="error"
                title="Search didn't work"
                body={search.error}
                action={<Button size="small" variant="outlined" onClick={() => setReload((value) => value + 1)}>Try again</Button>}
              />
            </Fade>
          ) : search.result && items.length === 0 && !search.loading ? (
            <Fade key={`empty-${search.resultKey}`} reduced={reduced}>
              <Notice
                icon={<SearchX size={22} />}
                title={query.trim() ? `No jobs match “${query.trim()}”` : "No jobs match these filters"}
                body="Try fewer words, another spelling, or a different filter. Search looks at company, position and the job description."
                action={
                  <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
                    {query.trim() ? (
                      <Button size="small" variant="contained" disableElevation startIcon={<Sparkles size={15} />} onClick={() => askInstead(query)}>
                        Ask AI instead
                      </Button>
                    ) : null}
                    {hasFilters ? (
                      <Button size="small" variant="outlined" onClick={() => setSearchFilters({ profile: null, status: null, source: null })}>
                        Clear filters
                      </Button>
                    ) : null}
                  </Box>
                }
              />
            </Fade>
          ) : search.result ? (
            <motion.div
              key={`results-${search.resultKey}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: search.loading ? 0.6 : 1, transition: transition.fast }}
              exit={{ opacity: 0, transition: transition.exitFast }}
            >
              <ResultsHeader total={search.result.total} shown={items.length} scanned={search.result.scanned} />
              <Box sx={{ display: "grid", gap: 1 }}>
                {items.map((job, index) => (
                  <motion.div
                    key={`${job.source}|${job.listingId}|${job.companyName}|${job.position}|${index}`}
                    data-index={index}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0, transition: { ...transition.base, delay: reduced ? 0 : staggerDelay(index) } }}
                    style={{ position: "relative" }}
                    onClick={() => setSelected(index)}
                    onDoubleClick={() => openJob(job)}
                  >
                    {index === selected ? (
                      <motion.div
                        layoutId="assistant-search-selection"
                        transition={reduced ? { duration: 0 } : transition.layout}
                        style={{ position: "absolute", inset: -1, borderRadius: 13, border: `1.5px solid ${t.primary}`, pointerEvents: "none", zIndex: 1 }}
                      />
                    ) : null}
                    <JobCard id={`assistant-search-option-${index}`} job={job} selected={index === selected} />
                  </motion.div>
                ))}
              </Box>
              {search.result.total > items.length ? (
                <Typography sx={{ mt: 1.5, fontSize: 12, color: t.textTertiary, textAlign: "center" }}>
                  Showing the best {items.length} of {search.result.total}. Add a word or a filter to narrow it down.
                </Typography>
              ) : null}
            </motion.div>
          ) : (
            <Fade key="loading" reduced={reduced}>
              <SkeletonCards />
            </Fade>
          )}
        </AnimatePresence>
      </Box>

      <Box
        sx={{
          display: { xs: "none", sm: "flex" },
          alignItems: "center",
          gap: 1.75,
          px: 2,
          height: 36,
          flexShrink: 0,
          borderTop: `1px solid ${t.divider}`,
          fontSize: 11.5,
          color: t.textTertiary,
          bgcolor: t.subtle,
        }}
      >
        <Hint keys={["↑", "↓"]} label="Move" />
        <Hint keys={[<CornerDownLeft key="enter" size={11} />]} label="Open posting" />
        <Box sx={{ ml: "auto" }}>
          <Hint keys={[modKey, "J"]} label="Ask AI" />
        </Box>
      </Box>
    </Box>
  );
}

function Fade({ children, reduced }: { children: React.ReactNode; reduced: boolean }) {
  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0, transition: transition.fast }}
      exit={{ opacity: 0, transition: transition.exitFast }}
    >
      {children}
    </motion.div>
  );
}

function QueryKindBadge({ query }: { query: AssistantQuery | null }) {
  const t = useAssistantTokens();
  if (!query || (query.kind !== "id" && query.kind !== "link")) {
    return null;
  }
  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        height: 22,
        px: 0.875,
        borderRadius: "6px",
        fontSize: 11.5,
        fontWeight: 600,
        color: t.secondary,
        bgcolor: t.mode === "dark" ? "rgba(167, 139, 250, 0.14)" : "#f4effe",
        whiteSpace: "nowrap",
      }}
    >
      {query.kind === "id" ? <Hash size={12} /> : <Link2 size={12} />}
      {query.kind === "id" ? `Job ID ${query.id ?? ""}` : "Link"}
    </Box>
  );
}

function ResultsHeader({ total, shown, scanned }: { total: number; shown: number; scanned: number }) {
  const t = useAssistantTokens();
  return (
    <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", mb: 1, px: 0.25 }}>
      <Typography sx={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase", color: t.textTertiary }}>
        {total === 1 ? "1 job" : `${total.toLocaleString()} jobs`}
        {total > shown ? ` · top ${shown}` : ""}
      </Typography>
      <Typography sx={{ fontSize: 11.5, color: t.textTertiary, fontVariantNumeric: "tabular-nums" }}>
        {scanned.toLocaleString()} rows searched
      </Typography>
    </Box>
  );
}

function IdleState({ onPick }: { onPick: (value: string) => void }) {
  const t = useAssistantTokens();
  const [searches, setSearches] = useState(() => recentSearches());
  const jobs = useMemo(() => recentJobs(), []);

  return (
    <Box sx={{ display: "grid", gap: 2.5 }}>
      {searches.length > 0 ? (
        <Section
          title="Recent searches"
          action={
            <ButtonBase
              onClick={() => {
                forgetSearches();
                setSearches([]);
              }}
              sx={{ fontSize: 12, fontWeight: 600, color: t.textTertiary, borderRadius: "6px", px: 0.75, "&:hover": { color: t.text } }}
            >
              Clear
            </ButtonBase>
          }
        >
          {searches.map((item) => (
            <Row key={item} icon={<Clock size={15} />} label={item} onClick={() => onPick(item)} />
          ))}
        </Section>
      ) : null}

      {jobs.length > 0 ? (
        <Section title="Recently viewed">
          {jobs.map((job) => (
            <Row
              key={`${job.listingId}|${job.link}|${job.companyName}`}
              icon={<ExternalLink size={15} />}
              label={
                <>
                  <Box component="span" sx={{ fontWeight: 600, color: t.text }}>{job.companyName}</Box>
                  <Box component="span" sx={{ color: t.textSecondary }}> · {job.position}</Box>
                </>
              }
              trailing={job.listingId || undefined}
              onClick={() => {
                const url = isHttpUrl(job.link) ? job.link : isHttpUrl(job.spreadsheetUrl) ? job.spreadsheetUrl : null;
                if (url) {
                  window.open(url, "_blank", "noopener,noreferrer");
                }
              }}
            />
          ))}
        </Section>
      ) : null}

      <Section title="Try">
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, px: 0.25 }}>
          {examples.map((example) => (
            <ButtonBase
              key={example}
              onClick={() => onPick(example.replace("…", ""))}
              sx={{
                height: 28,
                px: 1.25,
                borderRadius: `${t.radius.pill}px`,
                border: `1px solid ${t.divider}`,
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 12,
                color: t.textSecondary,
                "&:hover": { bgcolor: t.subtle, color: t.text },
              }}
            >
              {example}
            </ButtonBase>
          ))}
        </Box>
        <Typography sx={{ fontSize: 12.5, color: t.textTertiary, mt: 1.25, px: 0.25, lineHeight: "18px" }}>
          A job ID or a link finds that exact job. Words search company, position and the description. Add
          <Box component="code" sx={{ mx: 0.5, fontSize: 11.5, color: t.textSecondary }}>company:</Box>
          or
          <Box component="code" sx={{ mx: 0.5, fontSize: 11.5, color: t.textSecondary }}>status:</Box>
          to be precise.
        </Typography>
      </Section>
    </Box>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const t = useAssistantTokens();
  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.75, px: 0.25 }}>
        <Typography sx={{ fontSize: 11.5, fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: t.textTertiary }}>
          {title}
        </Typography>
        {action}
      </Box>
      {children}
    </Box>
  );
}

function Row({ icon, label, trailing, onClick }: { icon: React.ReactNode; label: React.ReactNode; trailing?: string; onClick: () => void }) {
  const t = useAssistantTokens();
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        width: "100%",
        justifyContent: "flex-start",
        gap: 1.25,
        height: 36,
        px: 1,
        borderRadius: `${t.radius.control}px`,
        fontFamily: "inherit",
        fontSize: 13,
        color: t.textSecondary,
        textAlign: "left",
        "&:hover": { bgcolor: t.subtle },
        "&.Mui-focusVisible": { outline: `2px solid ${t.focusRing}` },
      }}
    >
      <Box component="span" sx={{ color: t.textTertiary, display: "inline-flex" }}>{icon}</Box>
      <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</Box>
      {trailing ? (
        <Box component="span" sx={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 11.5, color: t.textTertiary }}>
          {trailing}
        </Box>
      ) : null}
    </ButtonBase>
  );
}

export function Notice({
  icon,
  title,
  body,
  action,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  title: string;
  body: React.ReactNode;
  action?: React.ReactNode;
  tone?: "neutral" | "error" | "warning";
}) {
  const t = useAssistantTokens();
  const color = tone === "error" ? t.error : tone === "warning" ? t.warning : t.primary;
  return (
    <Box sx={{ textAlign: "center", py: 5, px: 3, display: "grid", justifyItems: "center", gap: 1 }}>
      <Box
        sx={{
          width: 48,
          height: 48,
          borderRadius: "14px",
          display: "grid",
          placeItems: "center",
          color,
          bgcolor: tone === "neutral" ? t.primarySoft : t.mode === "dark" ? "rgba(248, 113, 113, 0.12)" : tone === "error" ? "#fdeeee" : "#fdf4e6",
          mb: 0.5,
        }}
      >
        {icon}
      </Box>
      <Typography sx={{ fontSize: 15, fontWeight: 650, color: t.text }}>{title}</Typography>
      <Typography sx={{ fontSize: 13, color: t.textSecondary, maxWidth: 320, lineHeight: "19px" }}>{body}</Typography>
      {action ? <Box sx={{ mt: 1 }}>{action}</Box> : null}
    </Box>
  );
}

function SkeletonCards() {
  const t = useAssistantTokens();
  return (
    <Box sx={{ display: "grid", gap: 1, mt: 3.5 }}>
      {[0, 1, 2].map((index) => (
        <Box
          key={index}
          sx={{
            height: 104,
            borderRadius: `${t.radius.card}px`,
            border: `1px solid ${t.divider}`,
            background: `linear-gradient(90deg, ${t.subtle} 0%, ${t.paper} 50%, ${t.subtle} 100%)`,
            backgroundSize: "200% 100%",
            animation: "assistantShimmer 1.4s ease-in-out infinite",
            "@keyframes assistantShimmer": { "0%": { backgroundPosition: "100% 0" }, "100%": { backgroundPosition: "-100% 0" } },
            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
          }}
        />
      ))}
    </Box>
  );
}

function Hint({ keys, label }: { keys: React.ReactNode[]; label: string }) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
      {keys.map((key, index) => (
        <Kbd key={index}>{key}</Kbd>
      ))}
      <Box component="span" sx={{ ml: 0.25 }}>{label}</Box>
    </Box>
  );
}
