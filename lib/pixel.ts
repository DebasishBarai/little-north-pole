// Meta Pixel helpers. Everything is a no-op when NEXT_PUBLIC_META_PIXEL_ID is not set.
// Only event names, value and currency are sent. Never send a child's details.

export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";

export const PRICE = { single: 14, family: 19 } as const;

type Fbq = (cmd: "track" | "init", event: string, params?: Record<string, unknown>, opts?: { eventID?: string }) => void;

export function track(event: string, params?: Record<string, unknown>, eventID?: string) {
  if (!PIXEL_ID || typeof window === "undefined") return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  if (!fbq) return;
  fbq("track", event, params, eventID ? { eventID } : undefined);
}
