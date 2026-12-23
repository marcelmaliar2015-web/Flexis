import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, Ban, Check, CircleAlert, Copy, KeyRound, Lock, RotateCcw, ShieldCheck, Sparkles, Square, WifiOff } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { transition, useMotionSafe } from "@/ui/motion";
import { assistantKeys, getAssistantStatus } from "@/features/assistant/api";
import { copyText } from "@/features/assistant/format";
import { AnswerMarkdown } from "@/features/assistant/Markdown";
import { COLLAPSED_CARDS, ResultBlock, cardDomId } from "@/features/assistant/ResultBlock";
import { ask, retry, setChatDraft, stopAnswer, useAssistantState, type ChatMessage } from "@/features/assistant/store";
import { useAssistantTokens } from "@/features/assistant/theme";
import type { AssistantErrorCode } from "@/features/assistant/types";

const examplePrompts = [
  "Did I already apply to Acme?",
  "How many jobs did I apply to this week?",
  "Senior backend roles added this week I haven't applied to",
  "Show the resume I used for FX-00412",
];

export function AskTab() {
  const messages = useAssistantState((state) => state.chat.messages);
  const streaming = useAssistantState((state) => state.chat.streaming);
  const status = useQuery({ queryKey: assistantKeys.status, queryFn: getAssistantStatus, staleTime: 60_000 });
  const scrollRef = useRef<HTMLDivElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const [paneHeight, setPaneHeight] = useState(0);
  const { reduced } = useMotionSafe();

  // The panel never scrolls by itself while an answer streams. Sending a question moves that question to the top
  // once; its answer then fills the space reserved below it (the last turn is at least one pane tall), so the
  // explanation is read from the top and long job lists simply continue below. "Jump to latest" goes to the end.
  const lastQuestionIndex = messages.map((message) => message.role).lastIndexOf("user");
  const lastQuestion = lastQuestionIndex >= 0 ? messages[lastQuestionIndex] : undefined;
  const last = messages[messages.length - 1];
  const updateMoreBelow = () => {
    const element = scrollRef.current;
    if (element) {
      setMoreBelow(element.scrollHeight - element.scrollTop - element.clientHeight > 160);
    }
  };
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(() => setPaneHeight(element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const element = scrollRef.current;
    const question = lastQuestion ? element?.querySelector<HTMLElement>(`[data-turn="${lastQuestion.id}"]`) : null;
    if (element && question) {
      element.scrollTop = Math.max(0, question.offsetTop - 12);
    }
  }, [lastQuestion?.id, paneHeight > 0]);
  useLayoutEffect(updateMoreBelow, [messages.length, last?.text, last?.results.length, last?.tools.length, last?.status, paneHeight]);
  const jumpToLatest = () => {
    const element = scrollRef.current;
    element?.scrollTo({ top: element.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  };

  const unavailable = status.data && status.data.status !== "ready" ? status.data : null;
  const outOfMessages = status.data?.messagesLeftToday === 0;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <Box sx={{ position: "relative", flex: 1, minHeight: 0, display: "flex" }}>
      <Box
        ref={scrollRef}
        onScroll={updateMoreBelow}
        sx={{ position: "relative", flex: 1, minHeight: 0, overflowY: "auto", px: 2, py: 2, scrollbarGutter: "stable" }}
      >
        {messages.length === 0 ? (
          <EmptyChat unavailable={unavailable?.message ?? null} disabled={Boolean(unavailable) || outOfMessages} />
        ) : (
          <Box role="log" aria-live="polite" aria-relevant="additions" sx={{ display: "grid", gap: 2.5 }}>
            {messages.slice(0, Math.max(0, lastQuestionIndex)).map((message) => renderMessage(message, false))}
            {lastQuestionIndex >= 0 ? (
              <Box
                sx={{
                  display: "grid",
                  gap: 2.5,
                  alignContent: "start",
                  // Room for the answer under the question, so it can sit at the top without the pane scrolling.
                  minHeight: paneHeight > 0 ? `${paneHeight - 32}px` : undefined,
                }}
              >
                {messages.slice(lastQuestionIndex).map((message, index, rest) => renderMessage(message, index === rest.length - 1))}
              </Box>
            ) : (
              messages.map((message, index) => renderMessage(message, index === messages.length - 1))
            )}
          </Box>
        )}
      </Box>
      <AnimatePresence>
        {moreBelow ? (
          <motion.div
            key="jump"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0, transition: transition.fast }}
            exit={{ opacity: 0, y: 6, transition: transition.exitFast }}
            style={{ position: "absolute", left: "50%", bottom: 12, x: "-50%", zIndex: 1 }}
          >
            <JumpToLatest onClick={jumpToLatest} />
          </motion.div>
        ) : null}
      </AnimatePresence>
      </Box>
      <Composer
        disabled={Boolean(unavailable) || outOfMessages}
        streaming={streaming}
        placeholder={
          unavailable
            ? "Ask AI isn't available in this group"
            : outOfMessages
              ? "You've reached today's question limit"
              : "Ask about your jobs…"
        }
        left={status.data?.messagesLeftToday ?? null}
      />
    </Box>
  );
}

function EmptyChat({ unavailable, disabled }: { unavailable: string | null; disabled: boolean }) {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  return (
    <Box sx={{ display: "grid", justifyItems: "center", textAlign: "center", pt: 4, pb: 2, px: 1 }}>
      <Box
        sx={{
          width: 52,
          height: 52,
          borderRadius: "16px",
          display: "grid",
          placeItems: "center",
          background: t.brandSurface,
          color: "#fff",
          boxShadow: "0 10px 24px -10px rgba(76, 29, 149, 0.6)",
          mb: 2,
        }}
      >
        <Sparkles size={24} />
      </Box>
      <Typography sx={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.2px", color: t.text }}>Ask about your job search</Typography>
      <Typography sx={{ fontSize: 13, color: t.textSecondary, mt: 0.5, maxWidth: 320, lineHeight: "19px" }}>
        Flexis looks through your tracked jobs and answers with the matching job cards.
      </Typography>

      {unavailable ? (
        <Box
          role="status"
          sx={{
            mt: 2.5,
            display: "flex",
            gap: 1.25,
            textAlign: "left",
            p: 1.5,
            borderRadius: `${t.radius.card}px`,
            border: `1px solid ${t.mode === "dark" ? "rgba(251, 191, 36, 0.3)" : "#f7e0bd"}`,
            bgcolor: t.mode === "dark" ? "rgba(251, 191, 36, 0.08)" : "#fffaf0",
            color: t.text,
            fontSize: 13,
            lineHeight: "19px",
            maxWidth: 360,
          }}
        >
          <Box sx={{ color: t.warning, pt: "1px" }}>
            <KeyRound size={16} />
          </Box>
          <span>{unavailable} Search keeps working in the meantime.</span>
        </Box>
      ) : (
        <Box sx={{ display: "grid", gap: 0.75, mt: 2.5, width: "100%", maxWidth: 360 }}>
          {examplePrompts.map((prompt, index) => (
            <motion.div
              key={prompt}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { ...transition.base, delay: reduced ? 0 : 0.04 * index } }}
            >
              <ButtonBase
                disabled={disabled}
                onClick={() => void ask(prompt)}
                sx={{
                  width: "100%",
                  justifyContent: "flex-start",
                  textAlign: "left",
                  gap: 1,
                  minHeight: 38,
                  px: 1.5,
                  borderRadius: `${t.radius.control + 2}px`,
                  border: `1px solid ${t.divider}`,
                  bgcolor: t.paper,
                  fontFamily: "inherit",
                  fontSize: 13,
                  color: t.text,
                  transition: "background-color 80ms linear, border-color 80ms linear",
                  "&:hover": { bgcolor: t.subtle, borderColor: t.dividerStrong },
                  "&.Mui-focusVisible": { outline: `2px solid ${t.focusRing}` },
                }}
              >
                <Box component="span" sx={{ color: t.secondary, display: "inline-flex" }}>
                  <Sparkles size={14} />
                </Box>
                {prompt}
              </ButtonBase>
            </motion.div>
          ))}
        </Box>
      )}

      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75, mt: 3, maxWidth: 340, color: t.textTertiary, fontSize: 12, lineHeight: "17px", textAlign: "left" }}>
        <Box sx={{ pt: "1px", flexShrink: 0 }}>
          <ShieldCheck size={14} />
        </Box>
        <span>Only job fields (company, role, status, profile, dates, a short description) are sent to the AI. Mail content and contacts never are.</span>
      </Box>
    </Box>
  );
}

function renderMessage(message: ChatMessage, isLast: boolean) {
  return message.role === "user" ? (
    <UserBubble key={message.id} id={message.id} text={message.text} />
  ) : (
    <AnswerView key={message.id} message={message} isLast={isLast} />
  );
}

function JumpToLatest({ onClick }: { onClick: () => void }) {
  const t = useAssistantTokens();
  return (
    <ButtonBase
      onClick={onClick}
      aria-label="Jump to latest"
      sx={{
        gap: 0.75,
        height: 30,
        pl: 1.25,
        pr: 1.5,
        borderRadius: 999,
        fontFamily: "inherit",
        fontSize: 12.5,
        fontWeight: 600,
        color: t.text,
        bgcolor: t.paper,
        border: `1px solid ${t.dividerStrong}`,
        boxShadow: "0 4px 14px rgba(15, 23, 42, 0.12)",
        "&:hover": { bgcolor: t.subtle },
      }}
    >
      <ArrowDown size={14} /> Jump to latest
    </ButtonBase>
  );
}

function UserBubble({ id, text }: { id: string; text: string }) {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  return (
    <motion.div
      data-turn={id}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0, transition: transition.emphasized }}
      style={{ display: "flex", justifyContent: "flex-end" }}
    >
      <Box
        sx={{
          maxWidth: "85%",
          px: 1.5,
          py: 1,
          borderRadius: "14px 14px 4px 14px",
          bgcolor: t.mode === "dark" ? "rgba(129, 140, 248, 0.18)" : "#eef0ff",
          color: t.text,
          fontSize: 14,
          lineHeight: "20px",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {text}
      </Box>
    </motion.div>
  );
}

function AnswerView({ message, isLast }: { message: ChatMessage; isLast: boolean }) {
  const t = useAssistantTokens();
  const { reduced } = useMotionSafe();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [flash, setFlash] = useState<number | null>(null);
  const flashTimer = useRef<number | undefined>(undefined);
  const maxRef = message.results.reduce((max, block) => Math.max(max, ...block.cards.map((card) => card.ref), 0), 0);
  const activeTool = message.status === "streaming" ? [...message.tools].reverse().find((tool) => tool.phase === "start") : undefined;
  const thinking = message.status === "streaming" && !activeTool && message.text.length === 0;
  const showCards = message.text.length > 0 || message.status !== "streaming";

  const cite = useCallback(
    (ref: number) => {
      const block = message.results.find((item) => item.cards.some((card) => card.ref === ref));
      if (!block) {
        return;
      }
      const position = block.cards.findIndex((card) => card.ref === ref);
      if (position >= COLLAPSED_CARDS && !expanded[block.toolCallId]) {
        setExpanded((current) => ({ ...current, [block.toolCallId]: true }));
      }
      window.requestAnimationFrame(() => {
        document.getElementById(cardDomId(message.id, ref))?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
      });
      window.clearTimeout(flashTimer.current);
      setFlash(ref);
      flashTimer.current = window.setTimeout(() => setFlash(null), 1600);
    },
    [expanded, message.id, message.results, reduced],
  );

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  return (
    <Box sx={{ display: "flex", gap: 1.25, alignItems: "flex-start" }}>
      <Box
        aria-hidden
        sx={{
          width: 26,
          height: 26,
          borderRadius: "8px",
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
          background: t.brandSurface,
          color: "#fff",
          mt: "1px",
        }}
      >
        <Sparkles size={14} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, display: "grid", gap: 1.25, color: t.text }}>
        <AnimatePresence initial={false}>
          {activeTool ? (
            <motion.div
              key={activeTool.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: transition.fast }}
              exit={{ opacity: 0, transition: transition.exitFast }}
            >
              <ToolLine label={activeTool.label} />
            </motion.div>
          ) : null}
        </AnimatePresence>
        {thinking ? <ThinkingDots /> : null}
        {message.text.length > 0 ? (
          <AnswerMarkdown text={message.text} maxRef={maxRef} onCite={cite} caret={message.status === "streaming"} />
        ) : null}
        {message.status === "stopped" ? (
          <Typography sx={{ fontSize: 12.5, color: t.textTertiary, fontStyle: "italic" }}>Stopped.</Typography>
        ) : null}
        {message.error ? <ErrorCallout code={message.error.code} message={message.error.message} onRetry={() => retry(message.id)} /> : null}
        {showCards
          ? message.results.map((block, index) => (
              <ResultBlock
                key={block.toolCallId}
                messageId={message.id}
                block={block}
                index={index}
                expanded={Boolean(expanded[block.toolCallId])}
                onExpand={() => setExpanded((current) => ({ ...current, [block.toolCallId]: true }))}
                onCollapse={() => setExpanded((current) => ({ ...current, [block.toolCallId]: false }))}
                flashRef={flash}
              />
            ))
          : null}
        {message.status !== "streaming" && !message.error ? <AnswerActions message={message} /> : null}
        {isLast && message.status === "done" ? <FollowUps message={message} /> : null}
      </Box>
    </Box>
  );
}

function ToolLine({ label }: { label: string }) {
  const t = useAssistantTokens();
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1, fontSize: 13, color: t.textSecondary }}>
      <Box
        aria-hidden
        sx={{
          width: 14,
          height: 14,
          borderRadius: "50%",
          border: `2px solid ${t.primarySoft}`,
          borderTopColor: t.primary,
          animation: "assistantSpin 0.8s linear infinite",
          "@keyframes assistantSpin": { to: { transform: "rotate(360deg)" } },
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      />
      <span role="status">{label}</span>
    </Box>
  );
}

function ThinkingDots() {
  const t = useAssistantTokens();
  return (
    <Box role="status" aria-label="Thinking" sx={{ display: "inline-flex", gap: "5px", alignItems: "center", height: 20 }}>
      {[0, 1, 2].map((index) => (
        <Box
          key={index}
          sx={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            bgcolor: t.secondary,
            opacity: 0.35,
            animation: "assistantDot 1.2s ease-in-out infinite",
            animationDelay: `${index * 0.16}s`,
            "@keyframes assistantDot": { "0%, 80%, 100%": { opacity: 0.25, transform: "translateY(0)" }, "40%": { opacity: 0.9, transform: "translateY(-2px)" } },
            "@media (prefers-reduced-motion: reduce)": { animation: "none", opacity: 0.6 },
          }}
        />
      ))}
    </Box>
  );
}

const errorTitles: Record<AssistantErrorCode, string> = {
  disabled: "Ask AI is off",
  "no-key": "No AI key is set",
  "key-problem": "The AI key needs attention",
  limit: "Daily spending limit reached",
  "member-limit": "You've reached today's limit",
  permission: "No access",
  provider: "The AI provider had a problem",
  refusal: "The model declined",
  "too-long": "That question is too long",
  cancelled: "Stopped",
  internal: "Something went wrong",
  network: "Connection problem",
};

const retryable = new Set<AssistantErrorCode>(["provider", "refusal", "internal", "network"]);

function ErrorCallout({ code, message, onRetry }: { code: AssistantErrorCode; message: string; onRetry: () => void }) {
  const t = useAssistantTokens();
  const icon =
    code === "permission" ? <Lock size={16} /> : code === "network" ? <WifiOff size={16} /> : code === "limit" || code === "member-limit" ? <Ban size={16} /> : code === "no-key" || code === "key-problem" || code === "disabled" ? <KeyRound size={16} /> : <CircleAlert size={16} />;
  const warning = code === "limit" || code === "member-limit" || code === "disabled" || code === "no-key";
  return (
    <Box
      role="alert"
      sx={{
        display: "flex",
        gap: 1.25,
        p: 1.5,
        borderRadius: `${t.radius.card}px`,
        border: `1px solid ${warning ? (t.mode === "dark" ? "rgba(251, 191, 36, 0.3)" : "#f7e0bd") : t.mode === "dark" ? "rgba(248, 113, 113, 0.3)" : "#f8d4d4"}`,
        bgcolor: warning ? (t.mode === "dark" ? "rgba(251, 191, 36, 0.08)" : "#fffaf0") : t.mode === "dark" ? "rgba(248, 113, 113, 0.08)" : "#fff7f7",
      }}
    >
      <Box sx={{ color: warning ? t.warning : t.error, pt: "2px" }}>{icon}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 13.5, fontWeight: 650, color: t.text }}>{errorTitles[code] ?? "Something went wrong"}</Typography>
        <Typography sx={{ fontSize: 13, color: t.textSecondary, mt: 0.25, lineHeight: "19px" }}>{message}</Typography>
        {retryable.has(code) ? (
          <ButtonBase
            onClick={onRetry}
            sx={{ mt: 1, gap: 0.5, height: 28, px: 1.25, borderRadius: `${t.radius.control}px`, border: `1px solid ${t.divider}`, bgcolor: t.paper, fontFamily: "inherit", fontSize: 12.5, fontWeight: 600, color: t.text, "&:hover": { bgcolor: t.subtle } }}
          >
            <RotateCcw size={13} /> Try again
          </ButtonBase>
        ) : null}
      </Box>
    </Box>
  );
}

function AnswerActions({ message }: { message: ChatMessage }) {
  const t = useAssistantTokens();
  const streaming = useAssistantState((state) => state.chat.streaming);
  const [copied, setCopied] = useState(false);
  const seconds = message.done ? (message.done.latencyMs / 1000).toFixed(1) : null;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.25, mt: -0.5, color: t.textTertiary }}>
      <SmallAction
        label={copied ? "Copied" : "Copy answer"}
        onClick={async () => {
          if (await copyText(message.text)) {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1200);
          }
        }}
      >
        {copied ? <Check size={14} color={t.success} /> : <Copy size={14} />}
      </SmallAction>
      <SmallAction label="Retry" onClick={() => retry(message.id)} disabled={streaming}>
        <RotateCcw size={14} />
      </SmallAction>
      {seconds ? (
        <Typography component="span" sx={{ fontSize: 11.5, ml: 0.75, fontVariantNumeric: "tabular-nums" }}>
          {seconds} s
        </Typography>
      ) : null}
    </Box>
  );
}

function SmallAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  const t = useAssistantTokens();
  return (
    <Tooltip title={label} placement="top" enterDelay={400}>
      <span>
        <IconButton
          size="small"
          aria-label={label}
          onClick={onClick}
          disabled={disabled}
          sx={{ width: 28, height: 28, borderRadius: "8px", color: t.textTertiary, "&:hover": { color: t.text, bgcolor: t.subtle } }}
        >
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function FollowUps({ message }: { message: ChatMessage }) {
  const t = useAssistantTokens();
  const kinds = new Set(message.results.map((block) => block.kind));
  const suggestions = kinds.has("stats")
    ? ["Break it down by profile", "Compare with last week"]
    : kinds.has("detail")
      ? ["What's the status history?", "Any interviews for it?"]
      : message.results.some((block) => block.cards.length > 1)
        ? ["Which of these did I apply to?", "Only ones added this week"]
        : ["How many did I apply to this week?", "Show my latest interviews"];
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
      {suggestions.map((suggestion) => (
        <ButtonBase
          key={suggestion}
          onClick={() => void ask(suggestion)}
          sx={{
            height: 28,
            px: 1.25,
            borderRadius: `${t.radius.pill}px`,
            border: `1px solid ${t.divider}`,
            bgcolor: t.paper,
            fontFamily: "inherit",
            fontSize: 12.5,
            color: t.textSecondary,
            "&:hover": { bgcolor: t.subtle, color: t.text, borderColor: t.dividerStrong },
          }}
        >
          {suggestion}
        </ButtonBase>
      ))}
    </Box>
  );
}

function Composer({ disabled, streaming, placeholder, left }: { disabled: boolean; streaming: boolean; placeholder: string; left: number | null }) {
  const t = useAssistantTokens();
  const draft = useAssistantState((state) => state.chat.draft);
  const focusNonce = useAssistantState((state) => state.focusNonce);
  const open = useAssistantState((state) => state.open);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open && !disabled) {
      inputRef.current?.focus();
    }
  }, [focusNonce, open, disabled]);

  const send = () => {
    if (!draft.trim() || streaming || disabled) {
      return;
    }
    void ask(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  const canSend = draft.trim().length > 0 && !disabled;
  return (
    <Box sx={{ px: 2, pt: 1.25, pb: 1.5, borderTop: `1px solid ${t.divider}`, bgcolor: t.paper, flexShrink: 0 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-end",
          gap: 1,
          pl: 1.5,
          pr: 0.75,
          py: 0.75,
          borderRadius: "12px",
          border: `1px solid ${t.divider}`,
          bgcolor: disabled ? t.subtle : t.paper,
          transition: "border-color 140ms, box-shadow 140ms",
          "&:focus-within": { borderColor: t.primary, boxShadow: `0 0 0 3px ${t.primarySoft}` },
        }}
      >
        <InputBase
          inputRef={inputRef}
          multiline
          maxRows={5}
          value={draft}
          disabled={disabled}
          onChange={(event) => setChatDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          inputProps={{ "aria-label": "Ask the assistant", maxLength: 2000 }}
          sx={{ flex: 1, fontSize: 14, lineHeight: "20px", py: "5px", color: t.text, "& textarea::placeholder": { color: t.textTertiary, opacity: 1 } }}
        />
        {streaming ? (
          <Tooltip title="Stop" placement="top">
            <IconButton
              aria-label="Stop answering"
              onClick={stopAnswer}
              sx={{ width: 32, height: 32, borderRadius: "9px", bgcolor: t.text, color: t.paper, "&:hover": { bgcolor: t.text, opacity: 0.9 } }}
            >
              <Square size={12} fill="currentColor" />
            </IconButton>
          </Tooltip>
        ) : (
          <IconButton
            aria-label="Send"
            onClick={send}
            disabled={!canSend}
            sx={{
              width: 32,
              height: 32,
              borderRadius: "9px",
              background: canSend ? t.brandSurface : t.subtle,
              color: canSend ? "#fff" : t.textTertiary,
              transition: "transform 80ms linear",
              "&:active": { transform: "scale(.96)" },
              "&.Mui-disabled": { color: t.textTertiary, background: t.subtle },
            }}
          >
            <ArrowUp size={16} />
          </IconButton>
        )}
      </Box>
      <Typography sx={{ fontSize: 11.5, color: t.textTertiary, mt: 0.75, px: 0.25, display: "flex", justifyContent: "space-between", gap: 1 }}>
        <span>Answers can be wrong — check the job cards.</span>
        {left !== null && !disabled ? <span style={{ whiteSpace: "nowrap" }}>{left} left today</span> : null}
      </Typography>
    </Box>
  );
}
