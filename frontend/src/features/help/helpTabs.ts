export const helpTabItems = [
  {
    value: "overview",
    label: "Overview",
    summary: "Map of Flexis: screens, header, roles, and first run.",
  },
  {
    value: "using",
    label: "Using Flexis",
    summary: "Day-to-day guide to every screen, Ask AI, the Desktop app, and AI usage.",
  },
  {
    value: "google",
    label: "Google setup",
    summary: "Google Cloud client, APIs, scopes, Drive folders, and Connect Gmail.",
  },
  {
    value: "microsoft",
    label: "Microsoft setup",
    summary: "Eight clear Azure and Flexis steps to unlock Connect Outlook.",
  },
  {
    value: "operations",
    label: "Pipeline",
    summary: "Pipeline rows, Update, Forward, banned companies, and sheet lock.",
  },
  {
    value: "financial",
    label: "Financial",
    summary: "Listings, Applied, Interview, rates, and price.",
  },
  {
    value: "calendar",
    label: "Calendar",
    summary: "Interviews by month, week, day or agenda; status colors, shortcuts and settings.",
  },
  {
    value: "logs",
    label: "Logs",
    summary: "Dated activity for pipeline, catalog, financial, and Gmail.",
  },
  {
    value: "mailCheck",
    label: "Mail Check",
    summary: "Check all catches up the mailbox; auto-check runs on the API.",
  },
  {
    value: "problems",
    label: "Problems",
    summary: "Fixes when connect, sheets, or price do not match what you expect.",
  },
] as const;

export type HelpTabValue = (typeof helpTabItems)[number]["value"];
