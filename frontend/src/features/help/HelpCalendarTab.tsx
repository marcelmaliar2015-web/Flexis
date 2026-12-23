import Link from "@mui/material/Link";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import { Link as RouterLink } from "react-router-dom";
import { ArticleIntro, HelpArticle, HelpSection } from "@/features/help/helpUi";
import { appPaths } from "@/shared/config/paths";

const item = (primary: string, secondary: string) => (
  <ListItem disableGutters key={primary}>
    <ListItemText primary={primary} secondary={secondary} />
  </ListItem>
);

export function HelpCalendarTab() {
  return (
    <HelpArticle id="calendar">
      <ArticleIntro title="Interview calendar">
        Open{" "}
        <Link component={RouterLink} to={appPaths.calendar}>
          Calendar
        </Link>{" "}
        in the left nav to see every interview from Job Application → Interviews on a calendar. The number next to it is
        how many interviews you have today. You need access to Job Application to see it.
      </ArticleIntro>
      <HelpSection title="Views">
        <List disablePadding>
          {item("Month", "Six-week grid. Click a day number to open that day; “+N more” lists the rest.")}
          {item("Week, Work week, Day", "Time grid with a live “now” line. Hours outside your working hours are shaded; overlapping interviews sit side by side. Double-click an empty slot to add an interview at that time.")}
          {item("Agenda", "The next days as a list (7–60 days, set in Settings), with past interviews that still need an outcome at the top.")}
        </List>
      </HelpSection>
      <HelpSection title="Colors and states">
        <List disablePadding>
          {item("Upcoming / Needs outcome", "Not started yet, or its time has passed without a result (warning icon). Interviews starting soon glow and show “Soon”; one in progress shows “Now”.")}
          {item("Finished / Not billed / Cancelled", "Finished counts on Financial. Not billed (“Finished, not billed”) took place but isn’t counted; it shows a crossed-out banknote icon. Cancelled is dimmed and struck through, hidden by default.")}
          {item("Suggested", "Dashed, striped blocks are interview times Mail Check found in your mail that aren’t added yet. Review them in Job Application → Interviews.")}
          {item("Legend", "The chips under the toolbar are quick filters: click one to hide or show that state. The filter button adds profiles.")}
        </List>
      </HelpSection>
      <HelpSection title="Activity: job fetches and resumes">
        <List disablePadding>
          {item("Quiet summaries", "Turn on Job fetches and Resumes in the legend, the filter, or Settings → Calendar. They never appear as events: Month shows one line per day (jobs added, resumes made, a dot if a run failed), Week and Day show a thin hourly strip at the left of each day plus a total under the date, and Agenda adds one collapsed Activity row per day.")}
          {item("Details", "Click a line, strip or total for that day or hour: fetch runs with feed, jobs added and read, and status (opens Automation → Sources), and resumes by company and position, each opening the resume.")}
          {item("Access", "Job fetches need Automation › Sources and resumes need Job Application › Resume; without access that layer stays off.")}
        </List>
      </HelpSection>
      <HelpSection title="Details and actions">
        <List disablePadding>
          {item("Details", "Click an interview for its time (also in your other time zone when they differ), profile, notes, job link, resume and the mail it came from.")}
          {item("Actions", "Mark finished, finished but not billed, cancel, reopen, edit or delete — the same as in Job Application, which updates right away.")}
        </List>
      </HelpSection>
      <HelpSection title="Keyboard">
        <List disablePadding>
          {item("Move", "T today, ← and → previous and next, / search.")}
          {item("Views", "M month, W week, X work week, D day, A agenda. Esc closes the details panel.")}
        </List>
      </HelpSection>
      <HelpSection title="Settings">
        <List disablePadding>
          {item(
            "Settings → Calendar",
            "Your own choices (not the group’s): default view, first day of the week, 12/24-hour time, Flexis or device time zone, week numbers, agenda length, visible and working hours, working days, weekends, density, color theme, color by status/profile/company, which interviews show, default length and the “starting soon” window. The gear on the Calendar toolbar opens it.",
          )}
        </List>
      </HelpSection>
    </HelpArticle>
  );
}
