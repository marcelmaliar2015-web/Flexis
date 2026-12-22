import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Tooltip from "@mui/material/Tooltip";
import { alpha, useTheme } from "@mui/material/styles";
import { ArrowLeft, CalendarCheck, Check, CircleHelp, Eye, EyeOff, Info, LogOut, ShieldAlert, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import { isApiError } from "@/shared/api/errors";
import { useAuth } from "@/shared/auth/AuthProvider";
import type { SignInRequest } from "@/shared/types/auth";
import { BrandSurface } from "@/ui/brand/BrandSurface";
import { FlexisLogo, FlexisMark } from "@/ui/brand/FlexisLogo";
import { revealVariants, transition, useMotionSafe } from "@/ui/motion";
import { Field } from "@/ui/page/Field";

/* ------------------------------------------------------------------ notices + errors */

export type SignInNoticeKind = "signed-out" | "session-expired" | "impersonation-ended";
export type SignInNotice = SignInNoticeKind | { tone: "info" | "warning"; text: string };

const noticeCopy: Record<SignInNoticeKind, { tone: "info" | "warning"; text: string }> = {
  "signed-out": { tone: "info", text: "You have been signed out." },
  "session-expired": { tone: "warning", text: "Your session expired. Sign in again to continue." },
  "impersonation-ended": { tone: "info", text: "Impersonation ended. Sign in with your own account to continue." },
};

function resolveNotice(notice: SignInNotice | null | undefined) {
  if (!notice) return null;
  return typeof notice === "string" ? noticeCopy[notice] ?? null : notice;
}

function isNoticeKind(value: unknown): value is SignInNoticeKind {
  return value === "signed-out" || value === "session-expired" || value === "impersonation-ended";
}

/** Reads `location.state.notice` or `?notice=` (signed-out | session-expired | impersonation-ended). */
function noticeFromLocation(state: unknown, search: string): SignInNoticeKind | null {
  if (state && typeof state === "object" && "notice" in state && isNoticeKind((state as { notice: unknown }).notice)) {
    return (state as { notice: SignInNoticeKind }).notice;
  }
  const query = new URLSearchParams(search).get("notice");
  return isNoticeKind(query) ? query : null;
}

/** Plain-language error without account enumeration. */
export function signInErrorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.status === 429) return "Too many sign-in attempts. Wait a minute, then try again.";
    if (error.status >= 500) return "Flexis could not sign you in right now. Try again in a moment.";
    return "Email or password is incorrect.";
  }
  if (error instanceof Error && error.message.startsWith("Could not reach the API")) {
    return "Flexis is not reachable right now. Check your connection and try again.";
  }
  return "Email or password is incorrect.";
}

/** Same rule as RequireGuest: go back where the user came from, else the Dashboard. */
function landingPathFrom(state: unknown): string {
  const from = state && typeof state === "object" && "from" in state ? (state as { from: unknown }).from : null;
  if (!from || typeof from !== "object" || !("pathname" in from)) return "/dashboard";
  const pathname = (from as { pathname: unknown }).pathname;
  if (typeof pathname !== "string" || !pathname.startsWith("/") || pathname.startsWith("//") || pathname === "/" || pathname === "/sign-in") {
    return "/dashboard";
  }
  const search = "search" in from ? (from as { search: unknown }).search : "";
  return typeof search === "string" && search.startsWith("?") ? pathname + search : pathname;
}

/* ------------------------------------------------------------------ brand panel */

const valuePoints = [
  "Applications and pipeline runs tracked for you",
  "Recruiter mail labeled, with what needs action on top",
  "Desktop alerts the moment an interview request lands",
];

function FloatingProductCard() {
  return (
    <Box
      aria-hidden
      sx={{
        width: 300,
        borderRadius: "14px",
        p: "14px",
        background: "linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0.07))",
        border: "1px solid rgba(255,255,255,0.18)",
        backdropFilter: "blur(10px)",
        boxShadow: "0 24px 48px -20px rgba(8, 6, 40, 0.65)",
        animation: "fx-float 6s ease-in-out infinite",
        "@keyframes fx-float": { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-5px)" } },
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: "10px" }}>
        <Box sx={{ fontSize: 11, fontWeight: 650, letterSpacing: "0.6px", textTransform: "uppercase", color: "rgba(224,231,255,0.75)" }}>Need action</Box>
        <Box sx={{ fontSize: 11, fontWeight: 700, color: "#fde68a", bgcolor: "rgba(251,191,36,0.16)", border: "1px solid rgba(251,191,36,0.3)", px: "7px", py: "1px", borderRadius: 99 }}>3 new</Box>
      </Box>
      {[
        { company: "Northwind", subject: "Can you do Tue 2:00 PM?", tag: "Schedule", color: "#c4b5fd" },
        { company: "Acme Robotics", subject: "Share your availability", tag: "Availability", color: "#7dd3fc" },
        { company: "Globex", subject: "Next steps for your offer", tag: "Offer", color: "#86efac" },
      ].map((row, index) => (
        <Box key={row.company} sx={{ display: "flex", alignItems: "center", gap: "10px", py: "8px", borderTop: index === 0 ? "none" : "1px solid rgba(255,255,255,0.1)" }}>
          <Box sx={{ width: 28, height: 28, borderRadius: "8px", bgcolor: "rgba(255,255,255,0.14)", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, color: "#fff", flexShrink: 0 }}>
            {row.company.slice(0, 1)}
          </Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Box sx={{ fontSize: 12.5, fontWeight: 650, color: "#fff", lineHeight: "16px" }}>{row.company}</Box>
            <Box sx={{ fontSize: 11.5, color: "rgba(224,231,255,0.72)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "15px" }}>{row.subject}</Box>
          </Box>
          <Box sx={{ fontSize: 10.5, fontWeight: 650, color: row.color, border: `1px solid ${row.color}55`, borderRadius: "6px", px: "6px", py: "1px", flexShrink: 0 }}>{row.tag}</Box>
        </Box>
      ))}
    </Box>
  );
}

function BrandPanel() {
  return (
    <BrandSurface drift sx={{ display: { xs: "none", md: "flex" }, flexDirection: "column", p: { md: 5, lg: 7 }, minHeight: "100dvh" }}>
      <Box component={RouterLink} to="/" aria-label="Flexis home" sx={{ display: "inline-flex", alignSelf: "flex-start", textDecoration: "none", borderRadius: "10px" }}>
        <FlexisLogo size={34} wordmarkColor="#fff" />
      </Box>
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", maxWidth: 540, alignSelf: "center", py: 6 }}>
        <Box component="h2" sx={{ m: 0, fontSize: { md: 40, lg: 52 }, lineHeight: 1.05, fontWeight: 720, letterSpacing: "-0.03em", color: "#fff" }}>
          Your job search,
          <br />
          <Box component="span" sx={{ background: "linear-gradient(90deg, #c7d2fe, #7dd3fc)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
            on autopilot.
          </Box>
        </Box>
        <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 4, display: "grid", gap: "14px" }}>
          {valuePoints.map((point) => (
            <Box component="li" key={point} sx={{ display: "flex", alignItems: "flex-start", gap: "12px", fontSize: 15, lineHeight: "22px", color: "rgba(237, 240, 255, 0.9)" }}>
              <Box sx={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: "rgba(125, 211, 252, 0.18)", border: "1px solid rgba(125, 211, 252, 0.35)", color: "#7dd3fc", flexShrink: 0 }}>
                <Check size={13} strokeWidth={3} aria-hidden />
              </Box>
              {point}
            </Box>
          ))}
        </Box>
        <Box sx={{ mt: 6, position: "relative", height: 250 }}>
          <Box sx={{ position: "absolute", left: 0, top: 0 }}>
            <FloatingProductCard />
          </Box>
          <Box
            aria-hidden
            sx={{
              position: "absolute",
              left: 316,
              top: 192,
              display: { md: "none", lg: "flex" },
              alignItems: "center",
              gap: 1.25,
              px: 1.75,
              py: 1.25,
              borderRadius: "12px",
              bgcolor: "rgba(255,255,255,0.96)",
              color: "#0f1222",
              boxShadow: "0 20px 40px -18px rgba(8,6,40,0.7)",
              animation: "fx-float 6s ease-in-out -3s infinite",
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }}
          >
            <Box sx={{ width: 30, height: 30, borderRadius: "9px", display: "grid", placeItems: "center", bgcolor: "#eaf7ee", color: "#16a34a" }}>
              <CalendarCheck size={16} />
            </Box>
            <Box>
              <Box sx={{ fontSize: 11.5, color: "#5b6078", fontWeight: 550 }}>Interviews this week</Box>
              <Box sx={{ fontSize: 18, fontWeight: 700, lineHeight: "22px", fontVariantNumeric: "tabular-nums" }}>3</Box>
            </Box>
          </Box>
        </Box>
      </Box>
      <Box sx={{ fontSize: 12.5, color: "rgba(224,231,255,0.6)" }}>Demo data shown. © {new Date().getFullYear()} Flexis</Box>
    </BrandSurface>
  );
}

/* ------------------------------------------------------------------ form */

type Phase = "idle" | "submitting" | "success";

export type SignInViewProps = {
  /** Performs the sign-in. Throw to show an error. */
  onSubmit: (request: SignInRequest) => Promise<void>;
  /** Called after the success check has shown (≈650 ms). */
  onSignedIn?: () => void;
  notice?: SignInNotice | null;
  homeHref?: string;
  helpHref?: string;
  /** Preview / test hooks. */
  initialEmail?: string;
  initialPassword?: string;
  initialError?: string | null;
  initialPhase?: Phase;
  autoFocus?: boolean;
};

function SubmitButton({ phase }: { phase: Phase }) {
  const theme = useTheme();
  const success = phase === "success";
  return (
    <ButtonBase
      type="submit"
      disabled={phase !== "idle"}
      aria-live="polite"
      sx={{
        width: "100%",
        height: 44,
        borderRadius: "10px",
        fontSize: 15,
        fontWeight: 650,
        color: "#fff",
        bgcolor: success ? theme.palette.success.main : theme.palette.mode === "dark" ? "#6366f1" : theme.palette.primary.main,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(15,18,34,0.16), 0 8px 20px -10px rgba(79,70,229,0.7)",
        transition: "background-color 200ms cubic-bezier(.2,.8,.2,1), transform 80ms linear, box-shadow 140ms",
        "&:hover": { bgcolor: success ? theme.palette.success.main : theme.palette.mode === "dark" ? "#585ce6" : theme.palette.primary.dark },
        "&:active": { transform: "scale(0.98)" },
        "&.Mui-disabled": { color: "#fff" },
        "&.Mui-focusVisible": { boxShadow: `0 0 0 3px ${theme.palette.surface.focusRing}` },
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={phase}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1, transition: transition.fast }}
          exit={{ opacity: 0, scale: 0.9, transition: transition.exitFast }}
          style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
        >
          {phase === "idle" ? "Sign in" : null}
          {phase === "submitting" ? (
            <>
              <CircularProgress size={18} thickness={5} sx={{ color: "rgba(255,255,255,0.9)" }} />
              <span>Signing in…</span>
            </>
          ) : null}
          {success ? (
            <>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
                <motion.path d="M5 12.5 10 17.5 19 7.5" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }} />
              </svg>
              <span>Signed in</span>
            </>
          ) : null}
        </motion.span>
      </AnimatePresence>
    </ButtonBase>
  );
}

function NoticeBanner({ notice }: { notice: { tone: "info" | "warning"; text: string } }) {
  const theme = useTheme();
  const color = notice.tone === "warning" ? theme.palette.warning.main : theme.palette.info.main;
  const Icon = notice.tone === "warning" ? ShieldAlert : notice.text.startsWith("You have been signed out") ? LogOut : Info;
  return (
    <Box
      role="status"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        px: "12px",
        py: "9px",
        mb: 2,
        borderRadius: "10px",
        fontSize: 13,
        lineHeight: "18px",
        color: "text.primary",
        bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.14 : 0.08),
        border: `1px solid ${alpha(color, 0.25)}`,
      }}
    >
      <Icon size={16} color={color} aria-hidden style={{ flexShrink: 0 }} />
      {notice.text}
    </Box>
  );
}

/** Presentational sign-in (split layout). SignInPageNext wires it to the real auth. */
export function SignInView({
  onSubmit,
  onSignedIn,
  notice,
  homeHref = "/",
  helpHref = "/#help",
  initialEmail = "",
  initialPassword = "",
  initialError = null,
  initialPhase = "idle",
  autoFocus = true,
}: SignInViewProps) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const reduced = useReducedMotion() ?? false;
  const { pick } = useMotionSafe();
  const card = useAnimationControls();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState(initialPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [phase, setPhase] = useState<Phase>(initialPhase);
  const passwordRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const resolvedNotice = error ? null : resolveNotice(notice);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const detectCaps = (event: KeyboardEvent<HTMLInputElement>) => {
    if (typeof event.getModifierState === "function") setCapsLock(event.getModifierState("CapsLock"));
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== "idle") return;
    setError(null);
    setPhase("submitting");
    try {
      await onSubmit({ email: email.trim(), password });
      if (!mounted.current) return;
      setPhase("success");
      window.setTimeout(() => onSignedIn?.(), reduced ? 250 : 650);
    } catch (caught) {
      if (!mounted.current) return;
      setPhase("idle");
      setError(signInErrorMessage(caught));
      setPassword("");
      passwordRef.current?.focus();
      if (!reduced) void card.start({ x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.36, ease: "easeInOut" } });
    }
  }

  const fields: ReactNode[] = [
    <Field
      key="email"
      label="Email"
      type="email"
      name="email"
      autoComplete="username"
      inputMode="email"
      autoCapitalize="none"
      spellCheck={false}
      autoFocus={autoFocus}
      required
      placeholder="you@company.com"
      value={email}
      onChange={(event) => setEmail(event.target.value)}
      disabled={phase !== "idle"}
      sx={{ height: 44 }}
    />,
    <Field
      key="password"
      label="Password"
      type={showPassword ? "text" : "password"}
      name="password"
      autoComplete="current-password"
      required
      inputRef={passwordRef}
      value={password}
      onChange={(event) => setPassword(event.target.value)}
      onKeyDown={detectCaps}
      onKeyUp={detectCaps}
      onBlur={() => setCapsLock(false)}
      disabled={phase !== "idle"}
      helper={capsLock ? (
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "warning.main", fontWeight: 550 }}>
          <TriangleAlert size={13} aria-hidden /> Caps Lock is on
        </Box>
      ) : undefined}
      sx={{ height: 44, pr: "4px" }}
      endAdornment={
        <InputAdornment position="end">
          <Tooltip title={showPassword ? "Hide password" : "Show password"}>
            <IconButton
              size="small"
              onClick={() => setShowPassword((value) => !value)}
              onMouseDown={(event) => event.preventDefault()}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              edge="end"
              sx={{ mr: 0 }}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </IconButton>
          </Tooltip>
        </InputAdornment>
      }
    />,
    <SubmitButton key="submit" phase={phase} />,
  ];

  return (
    <Box sx={{ minHeight: "100dvh", display: "grid", gridTemplateColumns: { xs: "1fr", md: "55fr 45fr" }, bgcolor: "background.default" }}>
      <BrandPanel />

      <Box sx={{ display: "flex", flexDirection: "column", minHeight: "100dvh", position: "relative" }}>
        {/* Narrow screens: compact gradient header */}
        <BrandSurface sx={{ display: { xs: "flex", md: "none" }, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1.25, pt: 5, pb: 9, px: 3, textAlign: "center" }}>
          <Box component={RouterLink} to={homeHref} aria-label="Flexis home" sx={{ display: "inline-flex", textDecoration: "none" }}>
            <FlexisLogo size={32} wordmarkColor="#fff" />
          </Box>
          <Box sx={{ fontSize: 14, color: "rgba(224,231,255,0.82)" }}>Your job search, on autopilot.</Box>
        </BrandSurface>

        <Box sx={{ flex: 1, display: "flex", alignItems: { xs: "flex-start", md: "center" }, justifyContent: "center", px: { xs: 2, sm: 3 }, py: { xs: 0, md: 6 }, mt: { xs: -6, md: 0 }, position: "relative", zIndex: 1 }}>
          <motion.div animate={card} style={{ width: "100%", maxWidth: 400 }}>
            <Box
              sx={{
                bgcolor: "background.paper",
                border: `1px solid ${theme.palette.divider}`,
                borderRadius: "16px",
                p: { xs: "24px 20px", sm: "32px" },
                boxShadow: dark ? "0 24px 60px -28px rgba(0,0,0,0.8)" : "0 1px 2px rgba(15,18,34,0.04), 0 24px 60px -28px rgba(30, 27, 75, 0.28)",
              }}
            >
              <Box sx={{ display: { xs: "none", md: "block" }, mb: 2.5 }}>
                <FlexisMark size={40} title="" />
              </Box>
              <Box component="h1" sx={{ m: 0, fontSize: 24, lineHeight: "32px", fontWeight: 700, letterSpacing: "-0.3px" }}>
                Welcome back
              </Box>
              <Box sx={{ mt: 0.5, fontSize: 14, lineHeight: "20px", color: "text.secondary" }}>Sign in to your Flexis workspace.</Box>

              <AnimatePresence initial={false}>
                {error ? (
                  <motion.div key="error" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: transition.base }} exit={{ height: 0, opacity: 0, transition: transition.exitFast }} style={{ overflow: "hidden" }}>
                    <Box
                      role="alert"
                      sx={{
                        mt: 2,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "10px",
                        px: "12px",
                        py: "10px",
                        borderRadius: "10px",
                        fontSize: 13,
                        lineHeight: "18px",
                        color: dark ? "#fecaca" : "#991b1b",
                        bgcolor: alpha(theme.palette.error.main, dark ? 0.14 : 0.07),
                        border: `1px solid ${alpha(theme.palette.error.main, 0.22)}`,
                      }}
                    >
                      <TriangleAlert size={16} aria-hidden style={{ flexShrink: 0, marginTop: 1 }} />
                      {error}
                    </Box>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <Box sx={{ mt: 3 }}>
                {resolvedNotice ? <NoticeBanner notice={resolvedNotice} /> : null}
                <Box component="form" onSubmit={handleSubmit} sx={{ display: "grid", gap: 2 }} aria-label="Sign in">
                  {fields.map((field, index) => (
                    <motion.div key={index} variants={pick(revealVariants)} initial="hidden" animate="visible" custom={index + 1} style={index === fields.length - 1 ? { marginTop: 4 } : undefined}>
                      {field}
                    </motion.div>
                  ))}
                </Box>
              </Box>

              <Box sx={{ mt: 2.5, fontSize: 12.5, lineHeight: "18px", color: "text.secondary", textAlign: "center" }}>
                Accounts are created by your group admin.
              </Box>
            </Box>
          </motion.div>
        </Box>

        <Box component="footer" sx={{ display: "flex", justifyContent: "center", gap: 3, py: 3, fontSize: 13 }}>
          <Box component={RouterLink} to={homeHref} sx={footerLinkSx}>
            <ArrowLeft size={14} aria-hidden /> Back to home
          </Box>
          <Box component={RouterLink} to={helpHref} sx={footerLinkSx}>
            <CircleHelp size={14} aria-hidden /> Help
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

const footerLinkSx = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  color: "text.secondary",
  textDecoration: "none",
  fontWeight: 550,
  borderRadius: "6px",
  transition: "color 80ms linear",
  "&:hover": { color: "text.primary" },
} as const;

/* ------------------------------------------------------------------ wired page */

export type SignInPageNextProps = {
  /** Session notice; when omitted it is read from location.state.notice or ?notice=. */
  notice?: SignInNotice | null;
};

/**
 * Drop-in replacement for features/auth/SignInPage: same auth.signIn call. Routing after success is done by
 * RequireGuest as today; if the page is rendered outside the guard it navigates itself after the check.
 */
export function SignInPageNext({ notice }: SignInPageNextProps = {}) {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const resolved = notice !== undefined ? notice : noticeFromLocation(location.state, location.search);
  return (
    <SignInView
      notice={resolved}
      onSubmit={(request) => auth.signIn(request)}
      onSignedIn={() => navigate(landingPathFrom(location.state), { replace: true })}
    />
  );
}

export default SignInPageNext;
