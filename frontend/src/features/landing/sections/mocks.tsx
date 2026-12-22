/**
 * Product visuals for the landing page, built from the real UI components with clearly fictional demo data
 * (Northwind, Acme Robotics, Globex, Initech, Umbrella Labs, Hooli). Never real user data.
 */
import Box from "@mui/material/Box";
import { CalendarClock, ChartColumn, Inbox, Mail, Search, Send, Tag } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { FlexisMark } from "@/ui/brand/FlexisLogo";
import { StatusChip } from "@/ui/page/StatusChip";
import { StatTile } from "@/ui/page/StatTile";
import { statusTones } from "@/ui/status";
import { ink } from "@/features/landing/sections/common";

export const demoApplications = [
  { company: "Northwind", position: "Senior Backend Engineer", status: "Interview", age: "2d", id: "FX-00412" },
  { company: "Acme Robotics", position: "Platform Engineer", status: "Applied", age: "3d", id: "FX-00409" },
  { company: "Globex", position: "Staff Software Engineer", status: "Offer", age: "6d", id: "FX-00398" },
  { company: "Initech", position: "Data Engineer", status: "Availability", age: "8d", id: "FX-00391" },
  { company: "Umbrella Labs", position: "Site Reliability Engineer", status: "Need action", age: "9d", id: "FX-00377" },
  { company: "Hooli", position: "Software Engineer, Infra", status: "Rejected", age: "12d", id: "FX-00351" },
];

function CompanyBadge({ name, size = 26 }: { name: string; size?: number }) {
  const hues = ["#4f46e5", "#7c3aed", "#0284c7", "#059669", "#d97706", "#db2777"];
  const hue = hues[name.length % hues.length];
  return (
    <Box sx={{ width: size, height: size, borderRadius: "7px", display: "grid", placeItems: "center", fontSize: size * 0.42, fontWeight: 700, color: hue, bgcolor: `${hue}14`, border: `1px solid ${hue}26`, flexShrink: 0 }}>
      {name[0]}
    </Box>
  );
}

/** Applications table card (hero + deep dive). */
export function ApplicationsTableMock({ rows = 5, compact = false, showFilters = false }: { rows?: number; compact?: boolean; showFilters?: boolean }) {
  return (
    <Box sx={{ bgcolor: "#fff" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, pt: 1.75, pb: showFilters ? 1 : 1.5 }}>
        <Box sx={{ fontSize: 14, fontWeight: 650, color: ink.text, flex: 1 }}>Applications</Box>
        <Box sx={{ display: { xs: "none", sm: "flex" }, alignItems: "center", gap: "6px", height: 26, px: 1, borderRadius: "7px", bgcolor: "#f1f2f8", color: "#81869e", fontSize: 11.5 }}>
          <Search size={12} /> Search…
        </Box>
      </Box>
      {showFilters ? (
        <Box sx={{ display: "flex", gap: "6px", px: 2, pb: 1.5, flexWrap: "wrap" }}>
          {["Profile: Backend", "Status: Active", "Last 30 days"].map((chip) => (
            <Box key={chip} sx={{ fontSize: 11.5, fontWeight: 550, color: "#4a4f68", border: "1px solid #e1e4ee", borderRadius: "7px", px: 1, height: 24, display: "inline-flex", alignItems: "center" }}>
              {chip}
            </Box>
          ))}
        </Box>
      ) : null}
      <Box sx={{ display: "grid", gridTemplateColumns: compact ? "1fr auto" : { xs: "1fr auto", sm: "1fr auto 44px" }, alignItems: "center", px: 2, height: 30, bgcolor: "#f6f7fb", borderTop: "1px solid #eceef5", borderBottom: "1px solid #eceef5", fontSize: 11, fontWeight: 600, color: "#6b7089", columnGap: 2 }}>
        <span>Company · Position</span>
        <span>Status</span>
        {compact ? null : <Box component="span" sx={{ display: { xs: "none", sm: "block" }, textAlign: "right" }}>Age</Box>}
      </Box>
      {demoApplications.slice(0, rows).map((row, index) => (
        <Box
          key={row.id}
          sx={{
            display: "grid",
            gridTemplateColumns: compact ? "1fr auto" : { xs: "1fr auto", sm: "1fr auto 44px" },
            alignItems: "center",
            columnGap: 2,
            px: 2,
            height: 46,
            borderBottom: index === rows - 1 ? 0 : "1px solid #f0f1f6",
            bgcolor: index === 0 ? "rgba(79,70,229,0.04)" : "transparent",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
            <CompanyBadge name={row.company} />
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ fontSize: 12.5, fontWeight: 650, color: ink.text, lineHeight: "16px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.company}</Box>
              <Box sx={{ fontSize: 11.5, color: ink.muted, lineHeight: "15px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.position}</Box>
            </Box>
          </Box>
          <StatusChip status={row.status} />
          {compact ? null : (
            <Box sx={{ display: { xs: "none", sm: "block" }, fontSize: 12, color: ink.muted, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{row.age}</Box>
          )}
        </Box>
      ))}
    </Box>
  );
}

/** The Mail Check "Schedule" toast, like the Desktop card. */
export function ScheduleToast() {
  return (
    <Box
      sx={{
        width: 292,
        borderRadius: "12px",
        p: "11px 12px",
        display: "flex",
        gap: "10px",
        alignItems: "flex-start",
        bgcolor: "rgba(255,255,255,0.98)",
        border: "1px solid rgba(225,228,238,0.9)",
        boxShadow: "0 18px 40px -16px rgba(15,18,34,0.45)",
      }}
    >
      <FlexisMark size={26} title="" />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Box sx={{ fontSize: 12.5, fontWeight: 700, color: ink.text }}>Interview schedule</Box>
          <Box sx={{ fontSize: 10.5, color: ink.muted, ml: "auto" }}>now</Box>
        </Box>
        <Box sx={{ fontSize: 12, color: "#4a4f68", lineHeight: "16px", mt: "2px" }}>
          <b style={{ fontWeight: 650 }}>Northwind</b> · “Can you do Tue 2:00 PM?”
        </Box>
        <Box sx={{ display: "flex", gap: "6px", mt: "8px" }}>
          <Box sx={{ fontSize: 11, fontWeight: 650, color: "#fff", bgcolor: "#4f46e5", borderRadius: "6px", px: "8px", py: "3px" }}>Open mail</Box>
          <Box sx={{ fontSize: 11, fontWeight: 600, color: "#4a4f68", bgcolor: "#f1f2f8", borderRadius: "6px", px: "8px", py: "3px" }}>Later</Box>
        </Box>
      </Box>
    </Box>
  );
}

export function KpiTileMock() {
  return (
    <Box sx={{ width: 220, borderRadius: "12px", boxShadow: "0 18px 40px -18px rgba(15,18,34,0.45)" }}>
      <StatTile label="Applied this week" value={34} icon={<Send size={14} />} delta={{ value: "12%", direction: "up", positive: true }} />
    </Box>
  );
}

/** Mini app chrome around the applications table (hero). */
export function AppWindowMock() {
  const nav = [ChartColumn, Send, Mail, CalendarClock, Tag];
  return (
    <Box sx={{ display: "flex", bgcolor: "#fff", minHeight: 0 }}>
      <Box sx={{ width: 52, flexShrink: 0, borderRight: "1px solid #eceef5", bgcolor: "#fafbfe", display: { xs: "none", sm: "flex" }, flexDirection: "column", alignItems: "center", gap: "8px", py: "12px" }}>
        <FlexisMark size={24} title="" />
        <Box sx={{ height: 6 }} />
        {nav.map((Icon, index) => (
          <Box key={index} sx={{ width: 30, height: 30, borderRadius: "8px", display: "grid", placeItems: "center", color: index === 1 ? "#4338ca" : "#9a9fb5", bgcolor: index === 1 ? "rgba(79,70,229,0.1)" : "transparent" }}>
            <Icon size={15} strokeWidth={index === 1 ? 2.2 : 1.8} />
          </Box>
        ))}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <ApplicationsTableMock rows={5} />
      </Box>
    </Box>
  );
}

/** Mail Check three-column reading layout (deep dive). */
export function MailCheckMock() {
  const labels = [
    { name: "Need action", count: 12, tone: "amber" as const, active: true },
    { name: "Schedule", count: 3, tone: "violet" as const },
    { name: "Availability", count: 9, tone: "sky" as const },
    { name: "Applied", count: 41, tone: "indigo" as const },
    { name: "Rejected", count: 17, tone: "red" as const },
  ];
  const messages = [
    { from: "Northwind Recruiting", subject: "Interview: Tue or Wed?", snippet: "Would Tuesday at 2:00 PM work for a 45 minute…", label: "Schedule", time: "9:41" },
    { from: "Acme Robotics", subject: "Your availability next week", snippet: "Please share two or three windows that suit…", label: "Availability", time: "8:15" },
    { from: "Globex Talent", subject: "Next steps", snippet: "Thanks for your time last week. We'd like to…", label: "Offer", time: "Mon" },
  ];
  return (
    <Box sx={{ containerType: "inline-size" }}>
    <Box sx={{ display: "grid", gridTemplateColumns: "1fr", "@container (min-width: 480px)": { gridTemplateColumns: "150px 1fr" }, "@container (min-width: 820px)": { gridTemplateColumns: "150px 1fr 1.1fr" }, bgcolor: "#fff", minHeight: 300 }}>
      <Box sx={{ borderRight: "1px solid #eceef5", p: "12px 8px", display: "none", "@container (min-width: 480px)": { display: "block" }, bgcolor: "#fafbfe" }}>
        <Box sx={{ fontSize: 10.5, fontWeight: 650, letterSpacing: "0.6px", textTransform: "uppercase", color: "#81869e", px: 1, mb: 1 }}>Labels</Box>
        {labels.map((label) => (
          <Box key={label.name} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1, height: 30, borderRadius: "7px", bgcolor: label.active ? "rgba(79,70,229,0.08)" : "transparent", fontSize: 12, fontWeight: label.active ? 650 : 500, color: label.active ? "#4338ca" : "#4a4f68" }}>
            <Box sx={{ width: 7, height: 7, borderRadius: "50%", bgcolor: statusTones[label.tone].light.solid }} />
            <Box sx={{ flex: 1 }}>{label.name}</Box>
            <Box sx={{ fontSize: 11, color: "#81869e", fontVariantNumeric: "tabular-nums" }}>{label.count}</Box>
          </Box>
        ))}
      </Box>
      <Box sx={{ minWidth: 0, "@container (min-width: 820px)": { borderRight: "1px solid #eceef5" } }}>
        <Box sx={{ px: 2, py: 1.25, borderBottom: "1px solid #eceef5", display: "flex", alignItems: "center", gap: 1 }}>
          <Inbox size={14} color="#d97706" />
          <Box sx={{ fontSize: 12.5, fontWeight: 650, color: ink.text }}>12 to handle</Box>
          <Box sx={{ flex: 1, height: 4, borderRadius: 4, bgcolor: "#f1f2f8", ml: 1, overflow: "hidden" }}>
            <Box sx={{ width: "35%", height: "100%", bgcolor: "#d97706", borderRadius: 4 }} />
          </Box>
        </Box>
        {messages.map((message, index) => (
          <Box key={message.subject} sx={{ display: "flex", gap: 1.25, px: 2, py: 1.25, borderBottom: "1px solid #f0f1f6", bgcolor: index === 0 ? "rgba(79,70,229,0.05)" : "transparent", boxShadow: index === 0 ? "inset 3px 0 0 #4f46e5" : "none" }}>
            <CompanyBadge name={message.from} size={28} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Box sx={{ display: "flex", gap: 1 }}>
                <Box sx={{ fontSize: 12, fontWeight: 650, color: ink.text, flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{message.from}</Box>
                <Box sx={{ fontSize: 11, color: ink.muted }}>{message.time}</Box>
              </Box>
              <Box sx={{ fontSize: 12, color: ink.text, fontWeight: 550, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{message.subject}</Box>
              <Box sx={{ fontSize: 11.5, color: ink.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", mb: "6px" }}>{message.snippet}</Box>
              <StatusChip status={message.label} />
            </Box>
          </Box>
        ))}
      </Box>
      <Box sx={{ p: 2.25, display: "none", "@container (min-width: 820px)": { display: "block" } }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
          <StatusChip status="Schedule" />
          <Box sx={{ fontSize: 11, color: ink.muted, ml: "auto" }}>Today, 9:41</Box>
        </Box>
        <Box sx={{ fontSize: 15, fontWeight: 700, color: ink.text, letterSpacing: "-0.2px" }}>Interview: Tue or Wed?</Box>
        <Box sx={{ fontSize: 12, color: ink.muted, mt: 0.5 }}>Northwind Recruiting · to you</Box>
        <Box sx={{ mt: 2, display: "grid", gap: "8px" }}>
          {[96, 88, 92, 54].map((width, index) => (
            <Box key={index} sx={{ height: 7, width: `${width}%`, borderRadius: 4, bgcolor: "#eef0f6" }} />
          ))}
        </Box>
        <Box sx={{ mt: 2.5, p: 1.5, borderRadius: "10px", border: "1px solid #e4d8fc", bgcolor: "#faf7ff" }}>
          <Box sx={{ fontSize: 11.5, fontWeight: 650, color: "#6d28d9", mb: 0.5 }}>Detected times</Box>
          <Box sx={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {["Tue 2:00 PM", "Wed 10:30 AM"].map((slot) => (
              <Box key={slot} sx={{ fontSize: 11.5, fontWeight: 600, color: ink.text, bgcolor: "#fff", border: "1px solid #e4d8fc", borderRadius: "6px", px: 1, py: "3px" }}>{slot}</Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
    </Box>
  );
}

/** Statistics card: stacked weekly bars in the status palette; bars grow from the baseline once. */
export function StatisticsMock() {
  const reduced = useReducedMotion() ?? false;
  const weeks = [
    [14, 3, 2, 1],
    [18, 4, 2, 1],
    [12, 5, 3, 1],
    [22, 6, 3, 2],
    [19, 5, 4, 2],
    [26, 7, 4, 3],
    [24, 8, 5, 3],
    [30, 9, 6, 4],
  ];
  const series = [
    { name: "Applied", color: statusTones.indigo.light.solid },
    { name: "Interview", color: statusTones.violet.light.solid },
    { name: "Availability", color: statusTones.sky.light.solid },
    { name: "Offer", color: statusTones.green.light.solid },
  ];
  const max = Math.max(...weeks.map((week) => week.reduce((sum, value) => sum + value, 0)));
  return (
    <Box sx={{ bgcolor: "#fff", p: 2.25 }}>
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 2, flexWrap: "wrap" }}>
        <Box sx={{ flex: 1, minWidth: 160 }}>
          <Box sx={{ fontSize: 14, fontWeight: 650, color: ink.text }}>Applications by week</Box>
          <Box sx={{ fontSize: 12, color: ink.muted }}>Last 8 weeks · demo data</Box>
        </Box>
        <Box sx={{ display: "flex", bgcolor: "#f1f2f8", borderRadius: "9px", p: "3px", gap: "2px" }}>
          {["Week", "Month", "Quarter"].map((period, index) => (
            <Box key={period} sx={{ fontSize: 11.5, fontWeight: 600, px: 1.25, py: "3px", borderRadius: "7px", color: index === 0 ? ink.text : ink.muted, bgcolor: index === 0 ? "#fff" : "transparent", boxShadow: index === 0 ? "0 1px 2px rgba(15,18,34,0.12)" : "none" }}>
              {period}
            </Box>
          ))}
        </Box>
      </Box>
      <Box sx={{ position: "relative", mt: 2.5, height: 180, display: "flex", alignItems: "flex-end", gap: { xs: 1, sm: 1.5 }, px: 0.5, borderBottom: "1px solid #e6e8f0" }}>
        {[0.25, 0.5, 0.75].map((line) => (
          <Box key={line} sx={{ position: "absolute", left: 0, right: 0, bottom: `${line * 100}%`, borderTop: "1px dashed #eef0f6" }} />
        ))}
        {weeks.map((week, index) => {
          const total = week.reduce((sum, value) => sum + value, 0);
          return (
            <Box key={index} sx={{ flex: 1, height: "100%", display: "flex", alignItems: "flex-end", position: "relative" }}>
              <motion.div
                initial={reduced ? false : { scaleY: 0 }}
                whileInView={{ scaleY: 1 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1], delay: Math.min(index, 7) * 0.03 }}
                style={{ width: "100%", height: `${(total / max) * 100}%`, transformOrigin: "bottom", display: "flex", flexDirection: "column-reverse", gap: 2 }}
              >
                {week.map((value, seriesIndex) => (
                  <Box key={seriesIndex} sx={{ flex: value, bgcolor: series[seriesIndex].color, borderRadius: seriesIndex === week.length - 1 ? "4px 4px 1px 1px" : "1px", minHeight: 3 }} />
                ))}
              </motion.div>
            </Box>
          );
        })}
      </Box>
      <Box sx={{ display: "flex", gap: 2, mt: 1.75, flexWrap: "wrap" }}>
        {series.map((item) => (
          <Box key={item.name} sx={{ display: "flex", alignItems: "center", gap: "6px", fontSize: 12, color: "#4a4f68", fontWeight: 550 }}>
            <Box sx={{ width: 9, height: 9, borderRadius: "3px", bgcolor: item.color }} />
            {item.name}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
