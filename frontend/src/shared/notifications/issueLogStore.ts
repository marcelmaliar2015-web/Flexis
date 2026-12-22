/** Open state of the Issues drawer (the technical error log of this tab), so any surface can open it. */
type Listener = () => void;

let open = false;
const listeners = new Set<Listener>();

export function openIssueLog() {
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
