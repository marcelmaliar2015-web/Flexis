/** Open state of the Issues drawer (the technical error log of this tab), so any surface can open it. */
type Listener = () => void;

let open = false;
/** Only while signed in: the log holds the signed-in person's requests and errors. */
let available = false;
const listeners = new Set<Listener>();

export function setIssueLogAvailable(value: boolean) {
  if (available === value && (value || !open)) return;
  available = value;
  if (!value) open = false;
  listeners.forEach((listener) => listener());
}

export function isIssueLogAvailable(): boolean {
  return available;
}

export function openIssueLog() {
  if (!available) return;
  open = true;
  listeners.forEach((listener) => listener());
}

export function closeIssueLog() {
  open = false;
  listeners.forEach((listener) => listener());
}

export function isIssueLogOpen(): boolean {
  return open;
}

export function subscribeIssueLog(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
