import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { EMAIL_RE, validateKids } from "@/lib/letter";
import { DRAFT_ID_RE } from "@/lib/draft";
import { createCheckout, polarConfigured } from "@/lib/polar";

export const runtime = "nodejs";

function origin(req: Request) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = new Headers(req.headers);
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

// Set by Vercel. The first address is the visitor's own.
function visitor(req: Request) {
  const ip = (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "").trim();
  return { ip: isIP(ip) ? ip : undefined, country: req.headers.get("x-vercel-ip-country") };
}

export async function POST(req: Request) {
  if (!polarConfigured()) {
    return NextResponse.json({ error: "Checkout is being set up. Please try again in a little while." }, { status: 503 });
  }
  let body: { kids?: unknown; email?: unknown; draft?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  // Everything is filled in (and previewed) before payment, so it all goes in the checkout metadata.
  const { kids, error } = validateKids(body.kids);
  if (error) return NextResponse.json({ error }, { status: 422 });

  // Email is optional here: Polar asks for it on its page.
  const email = typeof body.email === "string" && EMAIL_RE.test(body.email.trim()) ? body.email.trim() : undefined;
  // Keys the photos kept in the buyer's browser, so the order page finds them after payment.
  const draft = typeof body.draft === "string" && DRAFT_ID_RE.test(body.draft) ? body.draft : undefined;
  const base = origin(req);
  const { ip, country } = visitor(req);
  try {
    const checkout = await createCheckout(kids, `${base}/thank-you?checkout_id={CHECKOUT_ID}`, `${base}/?preview=1#write`, { email, draft, ip });
    if (!checkout.url) throw new Error("No checkout url");
    // secret opens our own checkout page (/checkout); url is Polar's page for the same order, kept as a fallback.
    return NextResponse.json({ url: checkout.url, secret: checkout.client_secret ?? null, sandbox: process.env.POLAR_ENV === "sandbox", country });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not start checkout. Please try again." }, { status: 502 });
  }
}
