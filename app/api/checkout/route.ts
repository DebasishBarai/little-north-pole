import { NextResponse } from "next/server";
import { EMAIL_RE, emptyKid, validateKids } from "@/lib/letter";
import { createCheckout, polarConfigured } from "@/lib/polar";

export const runtime = "nodejs";

function origin(req: Request) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = new Headers(req.headers);
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

export async function POST(req: Request) {
  if (!polarConfigured()) {
    return NextResponse.json({ error: "Checkout is being set up. Please try again in a little while." }, { status: 503 });
  }
  let body: { kids?: unknown; email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  // Only names are asked for before payment. Everything else is filled in on the thank-you page.
  const { kids: named, error } = validateKids(body.kids, { requireDetails: false });
  if (error) return NextResponse.json({ error }, { status: 422 });
  const kids = named.map((k) => ({ ...emptyKid(), name: k.name }));

  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Please add your email so we can send your receipt." }, { status: 422 });
  const base = origin(req);
  try {
    const checkout = await createCheckout(kids, `${base}/thank-you?checkout_id={CHECKOUT_ID}`, `${base}/#write`, email);
    if (!checkout.url) throw new Error("No checkout url");
    return NextResponse.json({ url: checkout.url });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not start checkout. Please try again." }, { status: 502 });
  }
}
