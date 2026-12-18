// The order in progress, kept only in this browser (localStorage), so the form survives a reload or a
// trip to Polar's checkout and back. The id also keys the draft's photos in IndexedDB (lib/photo.ts)
// and travels in the checkout metadata, so the order page finds the same photos after payment.
import { Kid, MAX_KIDS, sanitizeKid } from "./letter";

const KEY = "lnp_draft";
const KEEP_DAYS = 30;

// ok[i] says whether the parent picked or typed child i's good deed and wish themselves. They start
// pre-filled with an idea, and Download asks them to confirm any they haven't touched.
export type Confirmed = { deed: boolean; wish: boolean };
export type Draft = { id: string; kids: Kid[]; at: number; ok?: Confirmed[] };

export const DRAFT_ID_RE = /^[A-Za-z0-9-]{8,40}$/;

function newId() {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {}
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

export function loadDraft(): Draft | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Draft> | null;
    if (!raw || typeof raw.id !== "string" || !DRAFT_ID_RE.test(raw.id) || !Array.isArray(raw.kids)) return null;
    if (Date.now() - (raw.at ?? 0) > KEEP_DAYS * 864e5) return null;
    const kids = raw.kids.slice(0, MAX_KIDS).map(sanitizeKid);
    const ok = Array.isArray(raw.ok)
      ? raw.ok.slice(0, MAX_KIDS).map((c) => ({ deed: Boolean(c?.deed), wish: Boolean(c?.wish) }))
      : undefined;
    return { id: raw.id, kids: kids.length ? kids : [sanitizeKid({})], at: raw.at ?? Date.now(), ok };
  } catch {
    return null;
  }
}

export function startDraft(kids: Kid[]): Draft {
  return { id: newId(), kids, at: Date.now() };
}

export function saveDraft(d: Draft) {
  try {
    // Raw values (not sanitized) so the form keeps exactly what was typed, trailing spaces included.
    localStorage.setItem(KEY, JSON.stringify({ ...d, at: Date.now() }));
  } catch {}
}

// Called once the order is paid. Its photos stay under the old id for the order page.
export function clearDraft(id: string) {
  try {
    if (loadDraft()?.id === id) localStorage.removeItem(KEY);
  } catch {}
}
