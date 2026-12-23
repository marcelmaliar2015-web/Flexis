import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import OutlinedInput from "@mui/material/OutlinedInput";
import Typography from "@mui/material/Typography";
import GlobalStyles from "@mui/material/GlobalStyles";
import { alpha, useTheme } from "@mui/material/styles";
import { Search, SearchX, X } from "lucide-react";
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { HelpCalendarTab } from "@/features/help/HelpCalendarTab";
import { HelpFinancialTab } from "@/features/help/HelpFinancialTab";
import { HelpGoogleTab } from "@/features/help/HelpGoogleTab";
import { HelpLogsTab } from "@/features/help/HelpLogsTab";
import { HelpMailCheckTab } from "@/features/help/HelpMailCheckTab";
import { HelpMicrosoftTab } from "@/features/help/HelpMicrosoftTab";
import { HelpOperationsTab } from "@/features/help/HelpOperationsTab";
import { HelpOverviewTab } from "@/features/help/HelpOverviewTab";
import { HelpProblemsTab } from "@/features/help/HelpProblemsTab";
import { HelpUsingTab } from "@/features/help/HelpUsingTab";
import { BareArticles, helpTabIcons } from "@/features/help/helpUi";
import { helpTabItems, type HelpTabValue } from "@/features/help/helpTabs";
import { EmptyState, PageContainer, PageHeader, PageTabs, type PageTab } from "@/ui/page";

const HIGHLIGHT = "help-search";

function isHelpTab(value: string | null): value is HelpTabValue {
  return helpTabItems.some((item) => item.value === value);
}

type Highlights = { set: (name: string, value: unknown) => void; delete: (name: string) => void };
type HighlightCtor = new (...ranges: Range[]) => unknown;

/** Marks every match of `query` inside `root` with the CSS Custom Highlight API (no DOM changes). */
function highlightMatches(root: HTMLElement | null, query: string) {
  const css = (globalThis as { CSS?: { highlights?: Highlights } }).CSS;
  const Highlight = (globalThis as { Highlight?: HighlightCtor }).Highlight;
  if (!css?.highlights || !Highlight) return;
  css.highlights.delete(HIGHLIGHT);
  if (!root || !query) return;
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.toLowerCase() ?? "";
    let index = text.indexOf(query);
    while (index !== -1 && ranges.length < 500) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + query.length);
      ranges.push(range);
      index = text.indexOf(query, index + query.length);
    }
  }
  css.highlights.set(HIGHLIGHT, new Highlight(...ranges));
}

export function HelpPage() {
  const theme = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab");
  const tab: HelpTabValue = isHelpTab(rawTab) ? rawTab : "overview";
  const [visited, setVisited] = useState<Record<HelpTabValue, boolean>>({
    overview: true,
    using: false,
    google: false,
    microsoft: false,
    operations: false,
    financial: false,
    calendar: false,
    logs: false,
    mailCheck: false,
    problems: false,
  });
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query.trim().toLowerCase());
  const searching = deferred.length >= 2;
  const resultsRef = useRef<HTMLDivElement>(null);
  const [matches, setMatches] = useState<{ sections: number; articles: number }>({ sections: 0, articles: 0 });

  useEffect(() => {
    setVisited((current) => (current[tab] ? current : { ...current, [tab]: true }));
  }, [tab]);

  function openTab(value: HelpTabValue) {
    setQuery("");
    setVisited((current) => ({ ...current, [value]: true }));
    const params = new URLSearchParams(searchParams);
    if (value === "overview") {
      params.delete("tab");
    } else {
      params.set("tab", value);
    }
    setSearchParams(params, { replace: true });
    window.scrollTo({ top: 0 });
  }

  // Search: show only the sections whose text contains the query, across every guide.
  useLayoutEffect(() => {
    const root = resultsRef.current;
    if (!searching || !root) {
      highlightMatches(null, "");
      return;
    }
    let sectionCount = 0;
    let articleCount = 0;
    root.querySelectorAll<HTMLElement>("[data-help-result]").forEach((result) => {
      let inArticle = 0;
      result.querySelectorAll<HTMLElement>("[data-help-section]").forEach((section) => {
        const hit = (section.textContent ?? "").toLowerCase().includes(deferred);
        section.style.display = hit ? "" : "none";
        if (hit) inArticle += 1;
      });
      result.querySelectorAll<HTMLElement>("[data-help-intro]").forEach((intro) => {
        intro.style.display = "none";
      });
      result.querySelectorAll<HTMLElement>("[data-help-article] > .MuiAlert-root").forEach((alert) => {
        alert.style.display = (alert.textContent ?? "").toLowerCase().includes(deferred) ? "" : "none";
      });
      result.style.display = inArticle > 0 ? "" : "none";
      sectionCount += inArticle;
      if (inArticle > 0) articleCount += 1;
    });
    setMatches({ sections: sectionCount, articles: articleCount });
    highlightMatches(root, deferred);
  }, [searching, deferred]);

  useEffect(() => () => highlightMatches(null, ""), []);

  const tabs: PageTab<HelpTabValue>[] = useMemo(
    () =>
      helpTabItems.map((item) => {
        const Icon = helpTabIcons[item.value];
        return { value: item.value, label: item.label, icon: <Icon size={16} aria-hidden /> };
      }),
    [],
  );

  const articles: Record<HelpTabValue, () => ReactNode> = {
    overview: () => <HelpOverviewTab onOpenTab={openTab} />,
    using: () => <HelpUsingTab onOpenTab={openTab} />,
    google: () => <HelpGoogleTab />,
    microsoft: () => <HelpMicrosoftTab />,
    operations: () => <HelpOperationsTab />,
    financial: () => <HelpFinancialTab />,
    calendar: () => <HelpCalendarTab />,
    logs: () => <HelpLogsTab />,
    mailCheck: () => <HelpMailCheckTab onOpenTab={openTab} />,
    problems: () => <HelpProblemsTab />,
  };

  const searchField = (
    <OutlinedInput
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setQuery("");
      }}
      placeholder="Search the guides…"
      inputProps={{ "aria-label": "Search the guides", type: "search" }}
      startAdornment={
        <InputAdornment position="start">
          <Search size={16} aria-hidden />
        </InputAdornment>
      }
      endAdornment={
        query ? (
          <InputAdornment position="end">
            <IconButton size="small" aria-label="Clear search" onClick={() => setQuery("")} edge="end">
              <X size={15} />
            </IconButton>
          </InputAdornment>
        ) : null
      }
      sx={{ width: { xs: "100%", sm: 320 }, "& input[type=search]::-webkit-search-cancel-button": { display: "none" } }}
    />
  );

  return (
    <PageContainer maxWidth={1280}>
      <GlobalStyles
        styles={{
          [`::highlight(${HIGHLIGHT})`]: {
            backgroundColor: alpha(theme.palette.warning.main, theme.palette.mode === "dark" ? 0.38 : 0.28),
            color: "inherit",
          },
        }}
      />
      <PageHeader
        title="Help"
        description="Guides for setting up and running Flexis. Start with Overview, or search every guide at once."
        actions={searchField}
      />

      {searching ? (
        <Box>
          <Typography role="status" aria-live="polite" sx={{ fontSize: 13.5, color: "text.secondary", mb: 2 }}>
            {matches.sections > 0
              ? `${matches.sections} ${matches.sections === 1 ? "section" : "sections"} in ${matches.articles} ${matches.articles === 1 ? "guide" : "guides"} mention “${query.trim()}”`
              : null}
          </Typography>
          {matches.sections === 0 ? (
            <Box sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: "12px", bgcolor: "background.paper" }}>
              <EmptyState
                icon={SearchX}
                title="No matching sections"
                description={`Nothing in the guides mentions “${query.trim()}”. Try a shorter or different word.`}
                action={
                  <Button variant="outlined" onClick={() => setQuery("")}>
                    Clear search
                  </Button>
                }
              />
            </Box>
          ) : null}
          <Box ref={resultsRef} sx={{ display: "grid", gap: 3 }}>
            {helpTabItems.map((item) => {
              const Icon = helpTabIcons[item.value];
              return (
                <Box key={item.value} data-help-result>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, mb: 1.25 }}>
                    <Typography variant="overline" component="h2" sx={{ m: 0, color: "text.secondary", display: "flex", alignItems: "center", gap: 0.75 }}>
                      <Icon size={14} aria-hidden /> {item.label}
                    </Typography>
                    <Button variant="text" size="small" onClick={() => openTab(item.value)}>
                      Open guide
                    </Button>
                  </Box>
                  <BareArticles>{articles[item.value]()}</BareArticles>
                </Box>
              );
            })}
          </Box>
        </Box>
      ) : (
        <>
          <PageTabs tabs={tabs} value={tab} onChange={openTab} aria-label="Help guides" />
          {helpTabItems.map((item) =>
            item.value === tab || visited[item.value] ? (
              <Box key={item.value} role="tabpanel" id={`tabpanel-${item.value}`} aria-labelledby={`tab-${item.value}`} hidden={item.value !== tab}>
                {articles[item.value]()}
              </Box>
            ) : null,
          )}
        </>
      )}
    </PageContainer>
  );
}
