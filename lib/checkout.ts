// The browser's side of our own checkout page (components/CheckoutForm.tsx).
//
// Our server creates the Polar checkout (app/api/checkout) and hands the browser its client secret. From
// there the page talks to Polar's public client endpoints, the same ones Polar's own checkout page uses:
// read the checkout, save the buyer's details, confirm the payment. Card details never touch our code:
// they are typed into Stripe's own frame, which turns them into a one-time token.

// These endpoints list the payment methods to offer (payment_method_types) from this version on.
const POLAR_VERSION = "2027-01";

export type Address = { country: string; line1?: string | null; city?: string | null; state?: string | null; postal_code?: string | null };
export type AddressField = "country" | "line1" | "city" | "state" | "postal_code";
type FieldMode = "required" | "optional" | "disabled";

export type PublicCheckout = {
  id: string;
  status: "open" | "expired" | "confirmed" | "succeeded" | "failed";
  total_amount: number;
  tax_amount: number | null;
  tax_behavior: "inclusive" | "exclusive" | null;
  currency: string;
  product_price?: { tax_behavior?: string | null } | null;
  customer_email: string | null;
  customer_name: string | null;
  customer_billing_address: Address | null;
  billing_address_fields: Record<AddressField, FieldMode>;
  payment_method_types?: string[];
  payment_processor_metadata: { publishable_key?: string; intent_status?: string; intent_client_secret?: string };
};

export type Details = { customer_email?: string; customer_name?: string; customer_billing_address?: Address };

// --- The checkout in progress -----------------------------------------------------------------
// Kept in this tab only (sessionStorage), not in the page address: the Meta Pixel reports page
// addresses, and the secret is what lets someone act on this checkout.

export type CheckoutSession = { secret: string; url: string; sandbox: boolean; country: string | null };

const KEY = "lnp_checkout";
const SECRET_RE = /^[\w-]{10,200}$/;

export function saveSession(s: CheckoutSession): boolean {
  try {
    if (!SECRET_RE.test(s.secret)) return false;
    sessionStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function loadSession(): CheckoutSession | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<CheckoutSession> | null;
    if (!s || typeof s.secret !== "string" || !SECRET_RE.test(s.secret) || typeof s.url !== "string") return null;
    return { secret: s.secret, url: s.url, sandbox: Boolean(s.sandbox), country: s.country ?? null };
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}

// --- Polar's client endpoints -------------------------------------------------------------------

export type FieldErrors = Partial<Record<"email" | "name" | AddressField, string>>;

// network: no usable answer (offline, or a server error), so whether it went through is unknown. closed: the checkout can no longer be paid from here
// (expired, or already paid). busy: Polar is still working on the last attempt.
type Kind = "network" | "closed" | "busy" | "fields" | "payment" | "other";

export class CheckoutError extends Error {
  constructor(public kind: Kind, message: string, public fields: FieldErrors = {}) {
    super(message);
  }
}

const FIELD_OF: Record<string, keyof FieldErrors> = {
  customer_email: "email",
  customer_name: "name",
  country: "country",
  line1: "line1",
  city: "city",
  state: "state",
  postal_code: "postal_code",
};
const FIELD_TEXT: FieldErrors = {
  email: "That email doesn't look right. Please check it.",
  state: "Please check the state.",
  postal_code: "Please check the ZIP or postal code.",
};

type Problem = { error?: string; detail?: string | { loc?: (string | number)[]; msg?: string }[] };

const UNREACHABLE = "We couldn't reach the payment service. Please check your connection and try again.";

function toError(status: number, data: Problem | null): CheckoutError {
  if (status >= 500) return new CheckoutError("network", UNREACHABLE);
  if (status === 422 && Array.isArray(data?.detail)) {
    const fields: FieldErrors = {};
    for (const d of data.detail) {
      const key = d.loc?.map(String).reverse().find((l) => l in FIELD_OF);
      if (key) fields[FIELD_OF[key]] = FIELD_TEXT[FIELD_OF[key]] ?? "Please check this.";
    }
    if (Object.keys(fields).length) return new CheckoutError("fields", "Please check the details marked in red.", fields);
  }
  const detail = typeof data?.detail === "string" ? data.detail : "";
  if (status === 400) return new CheckoutError("payment", detail || "Your payment didn't go through. Please try another card.");
  if (status === 409) return new CheckoutError("busy", "Your payment is still being processed.");
  if (status === 404 || status === 410 || data?.error === "NotOpenCheckout") return new CheckoutError("closed", detail);
  return new CheckoutError("other", "Something went wrong on the payment side. You have not been charged. Please try again.");
}

async function call(s: CheckoutSession, method: "GET" | "PATCH" | "POST", path = "", body?: unknown): Promise<PublicCheckout> {
  const base = s.sandbox ? "https://sandbox-api.polar.sh" : "https://api.polar.sh";
  let res: Response;
  try {
    res = await fetch(`${base}/v1/checkouts/client/${encodeURIComponent(s.secret)}${path}`, {
      method,
      headers: { Accept: "application/json", "Polar-Version": POLAR_VERSION, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new CheckoutError("network", UNREACHABLE);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw toError(res.status, data);
  if (!data) throw new CheckoutError("network", UNREACHABLE);
  return data as PublicCheckout;
}

export const getCheckout = (s: CheckoutSession) => call(s, "GET");
export const updateCheckout = (s: CheckoutSession, d: Details) => call(s, "PATCH", "", d);
export const confirmCheckout = (s: CheckoutSession, d: Details & { confirmation_token_id: string; payment_method_type: string }) => call(s, "POST", "/confirm", d);
// Reopens a checkout whose bank check (3-D Secure) was closed before it finished, so they can try again.
export const cancelPayment = (s: CheckoutSession) => call(s, "POST", "/cancel-payment");

export const isPaid = (c: PublicCheckout) => c.status === "confirmed" || c.status === "succeeded";

export function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
}
