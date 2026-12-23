import { PRICE } from "./pixel";
import { DETAIL_FIELDS, Kid, KidDetails, LIMITS, MAX_KIDS, validateKids } from "./letter";

const BASE = process.env.POLAR_ENV === "sandbox" ? "https://sandbox-api.polar.sh/v1" : "https://api.polar.sh/v1";

export const PRODUCTS = {
  single: process.env.POLAR_PRODUCT_SINGLE ?? "",
  family: process.env.POLAR_PRODUCT_FAMILY ?? "",
};

export function polarConfigured() {
  return Boolean(process.env.POLAR_ACCESS_TOKEN && PRODUCTS.single && PRODUCTS.family);
}

class PolarError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function polar<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN}`,
      "Polar-Version": "2026-10",
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new PolarError(res.status, `Polar ${path} ${res.status}: ${body.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

const FIELDS = Object.keys(LIMITS) as (keyof Kid)[];

// Kids are stored in checkout metadata, one key per field (k0_name, k0_deed, ...), so every value stays
// well under Polar's 500 character limit (4 children x 7 fields + 3 keys stays under its 50 key limit).
// Polar copies it to the order. No database needed. Orders placed between Dec 16 and 17, 2026 carried
// only names and got the rest after payment (see saveDetails), which kidsFromPurchase still reads.
// `draft` is the browser's id for the order in progress, which keys its photos on the buyer's device.
// `ip` is the buyer's address: without it Polar sees our server's, and can't tell which country they are in.
export type NewCheckout = { id: string; url: string; client_secret?: string };
export async function createCheckout(
  kids: Kid[],
  successUrl: string,
  returnUrl: string,
  { email, draft, ip }: { email?: string; draft?: string; ip?: string } = {}
): Promise<NewCheckout> {
  const metadata: Record<string, string> = { app: "little-north-pole", count: String(kids.length) };
  if (draft) metadata.draft = draft;
  kids.forEach((k, i) => FIELDS.forEach((f) => k[f] && (metadata[`k${i}_${f}`] = k[f])));
  const family = kids.length > 1;
  const product = family ? PRODUCTS.family : PRODUCTS.single;
  const body: Record<string, unknown> = {
    products: [product],
    // The price on the site is the whole price. Polar's default adds sales tax on top for US buyers, so $14
    // turned into $15.24 on the payment page. "inclusive" takes the tax out of our share instead.
    prices: { [product]: [{ amount_type: "fixed", price_currency: "usd", price_amount: (family ? PRICE.family : PRICE.single) * 100, tax_behavior: "inclusive" }] },
    success_url: successUrl,
    return_url: returnUrl,
    metadata,
  };
  if (ip) body.customer_ip_address = ip;
  const create = (b: Record<string, unknown>) => polar<NewCheckout>("/checkouts/", { method: "POST", body: JSON.stringify(b) });
  // The email, price and IP are extras. If Polar refuses one, open the checkout without it, so the buyer
  // isn't lost: it rejects emails it thinks can't receive mail (typos like gmial.com, reserved domains), and
  // without our price it uses the one in its catalog. The checkout page always shows Polar's own total.
  let attempt: Record<string, unknown> = email ? { ...body, customer_email: email } : body;
  for (let tries = 0; ; tries++) {
    try {
      return await create(attempt);
    } catch (e) {
      if (!(e instanceof PolarError && e.status === 422) || tries === 2) throw e;
      const { customer_email, prices, customer_ip_address, ...rest } = attempt;
      const badEmail = customer_email !== undefined && e.message.includes("customer_email");
      console.warn(`Polar rejected ${badEmail ? "customer_email" : "the price or IP"}, retrying without it: ${e.message}`);
      attempt = badEmail ? { ...rest, prices, customer_ip_address } : { ...rest, customer_email };
    }
  }
}

export type Purchase = {
  id: string;
  state: "paid" | "pending" | "failed";
  productId?: string;
  checkoutId?: string;
  customerId?: string;
  metadata: Record<string, unknown>;
};

type CheckoutRes = { id: string; status: string; product_id?: string; product?: { id: string }; customer_id?: string | null; metadata?: Record<string, unknown> };
type OrderRes = { id: string; status: string; paid?: boolean; product_id?: string; checkout_id?: string | null; customer_id?: string | null; metadata?: Record<string, unknown> };

// Accepts a checkout ID (from the success redirect) or an order ID (from Polar's receipt or customer portal).
export async function getPurchase(id: string): Promise<Purchase | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  try {
    const c = await polar<CheckoutRes>(`/checkouts/${encodeURIComponent(id)}`);
    const state = c.status === "succeeded" ? "paid" : ["failed", "expired"].includes(c.status) ? "failed" : "pending";
    return { id: c.id, state, productId: c.product_id ?? c.product?.id, checkoutId: c.id, customerId: c.customer_id ?? undefined, metadata: c.metadata ?? {} };
  } catch (e) {
    if (!(e instanceof PolarError && e.status === 404)) {
      console.error(e);
      return null;
    }
  }
  try {
    const o = await polar<OrderRes>(`/orders/${encodeURIComponent(id)}`);
    const paid = o.status === "paid" || o.status === "partially_refunded";
    const state = paid ? "paid" : ["refunded", "void"].includes(o.status) ? "failed" : "pending";
    return { id: o.id, state, productId: o.product_id, checkoutId: o.checkout_id ?? undefined, customerId: o.customer_id ?? undefined, metadata: o.metadata ?? {} };
  } catch (e) {
    if (!(e instanceof PolarError && e.status === 404)) console.error(e);
    return null;
  }
}

// --- Details added after payment -------------------------------------------------------------
// A paid checkout and its order can no longer take new metadata, so the details filled in on the
// thank-you page go into the Polar customer's metadata: one key per child per checkout,
// e.g. lnp_<checkout id without dashes>_0. Still no database.
// The value is a JSON array in DETAIL_FIELDS order. sanitizeKid caps every field, and quotes and
// backslashes are swapped out so nothing is escaped, which keeps it under Polar's 500 character limit.

type CustomerRes = { id: string; metadata?: Record<string, unknown> };

const detailKey = (checkoutId: string, i: number) => `lnp_${checkoutId.replace(/-/g, "")}_${i}`;

function encodeDetails(k: KidDetails) {
  return JSON.stringify(DETAIL_FIELDS.map((f) => k[f].replace(/"/g, "'").replace(/\\/g, "/")));
}

function decodeDetails(value: unknown): Partial<KidDetails> {
  if (typeof value !== "string") return {};
  try {
    const arr = JSON.parse(value);
    if (!Array.isArray(arr)) return {};
    return Object.fromEntries(DETAIL_FIELDS.map((f, i) => [f, typeof arr[i] === "string" ? arr[i] : ""]));
  } catch {
    return {};
  }
}

// Older checkouts may finish before Polar links the customer. The order always has it.
async function customerIdFor(p: Purchase): Promise<string | undefined> {
  if (p.customerId || !p.checkoutId) return p.customerId;
  const list = await polar<{ items: OrderRes[] }>(`/orders/?checkout_id=${encodeURIComponent(p.checkoutId)}&limit=1`);
  return list.items[0]?.customer_id ?? undefined;
}

async function customerMetadata(p: Purchase): Promise<Record<string, unknown>> {
  if (p.state !== "paid" || !p.checkoutId) return {};
  try {
    const customerId = await customerIdFor(p);
    if (!customerId) return {};
    const c = await polar<CustomerRes>(`/customers/${encodeURIComponent(customerId)}`);
    return c.metadata ?? {};
  } catch (e) {
    console.error(e);
    return {};
  }
}

export async function saveDetails(p: Purchase, kids: Kid[]) {
  if (!p.checkoutId) throw new Error("Purchase has no checkout");
  const customerId = await customerIdFor(p);
  if (!customerId) throw new Error("Purchase has no customer yet");
  const customer = await polar<CustomerRes>(`/customers/${encodeURIComponent(customerId)}`);
  // Send the whole object back so other keys survive whether Polar merges or replaces metadata.
  const metadata = { ...(customer.metadata ?? {}) } as Record<string, string | number | boolean>;
  kids.forEach((k, i) => (metadata[detailKey(p.checkoutId!, i)] = encodeDetails(k)));
  await polar<CustomerRes>(`/customers/${encodeURIComponent(customerId)}`, { method: "PATCH", body: JSON.stringify({ metadata }) });
}

// Names come from the checkout metadata, details from the customer metadata (or, for orders placed
// before details moved after payment, from the checkout metadata too).
export async function kidsFromPurchase(p: Purchase): Promise<Kid[] | null> {
  if (p.metadata.app !== "little-north-pole") return null;
  const raw: Record<string, unknown>[] = [];
  for (let i = 0; i < MAX_KIDS; i++) {
    const kid: Record<string, unknown> = {};
    FIELDS.forEach((f) => (kid[f] = p.metadata[`k${i}_${f}`] ?? ""));
    if (kid.name) raw.push(kid);
  }
  // Only orders that carried just names (Dec 16 to 17, 2026) need the details saved on the customer.
  if (raw.some((k) => !k.deed || !k.wish)) {
    const extra = await customerMetadata(p);
    raw.forEach((kid, i) => {
      const details = p.checkoutId ? decodeDetails(extra[detailKey(p.checkoutId, i)]) : {};
      Object.entries(details).forEach(([f, v]) => v && (kid[f] = v));
    });
  }
  const { kids, error } = validateKids(raw, { requireDetails: false });
  if (error) return null;
  return p.productId === PRODUCTS.family ? kids : kids.slice(0, 1);
}
