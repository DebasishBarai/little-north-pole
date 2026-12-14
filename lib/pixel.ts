// Meta Pixel helpers. Everything is a no-op when NEXT_PUBLIC_META_PIXEL_ID is not set.
// Only event names, value and currency are sent. Never send a child's details.

export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";

export const PRICE = { single: 14, family: 19 } as const;

type Cmd = "track" | "trackCustom";
type Fbq = (cmd: Cmd | "init", event: string, params?: Record<string, unknown>, opts?: { eventID?: string }) => void;
type Call = [Cmd, string, Record<string, unknown> | undefined, string | undefined];

const getFbq = () => (window as unknown as { fbq?: Fbq }).fbq;

// Events fired before the base code has run (e.g. a buyer landing on /#write) wait here and go out
// in the order they were fired, so the funnel never shows FormStart before ViewContent.
const pending: Call[] = [];
let polling = false;
let tries = 0;

function send([cmd, event, params, eventID]: Call) {
  getFbq()!(cmd, event, params, eventID ? { eventID } : undefined);
}

function flush() {
  if (getFbq()) {
    pending.splice(0).forEach(send);
    polling = false;
    return;
  }
  // Give up after ~10s (pixel blocked or offline) instead of polling forever.
  if (tries++ >= 40) {
    pending.length = 0;
    polling = false;
    return;
  }
  setTimeout(flush, 250);
}

function call(c: Call) {
  if (!PIXEL_ID || typeof window === "undefined") return;
  if (getFbq() && !pending.length) return send(c);
  pending.push(c);
  if (!polling) {
    polling = true;
    tries = 0;
    setTimeout(flush, 250);
  }
}

export function track(event: string, params?: Record<string, unknown>, eventID?: string) {
  call(["track", event, params, eventID]);
}

export function trackCustom(event: string, params?: Record<string, unknown>) {
  call(["trackCustom", event, params, undefined]);
}

// Funnel events that should go out at most once per page load.
const fired = new Set<string>();
export function once(key: string, fire: () => void) {
  if (fired.has(key)) return;
  fired.add(key);
  fire();
}
