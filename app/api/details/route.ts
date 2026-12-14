import { NextResponse } from "next/server";
import { DETAIL_FIELDS, validateKids } from "@/lib/letter";
import { getPurchase, kidsFromPurchase, saveDetails } from "@/lib/polar";

export const runtime = "nodejs";

// Saves the details collected on the thank-you page (age, good deed, wish, goal, pet, hometown)
// for a paid order. Names come from the checkout and can't be changed here.
export async function POST(req: Request) {
  let body: { id?: unknown; kids?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const purchase = await getPurchase(id);
  if (!purchase) return NextResponse.json({ error: "We couldn't find that order." }, { status: 404 });
  if (purchase.state !== "paid") return NextResponse.json({ error: "This payment hasn't completed yet." }, { status: 402 });

  const ordered = await kidsFromPurchase(purchase);
  if (!ordered?.length) return NextResponse.json({ error: "This order has no names on it. Please reply to your receipt email." }, { status: 422 });

  const submitted = Array.isArray(body.kids) ? body.kids : [];
  if (submitted.length !== ordered.length) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const raw = ordered.map((k, i) => {
    const s = (submitted[i] ?? {}) as Record<string, unknown>;
    return { ...k, ...Object.fromEntries(DETAIL_FIELDS.map((f) => [f, s[f]])) };
  });
  const { kids, error } = validateKids(raw);
  if (error) return NextResponse.json({ error }, { status: 422 });

  try {
    await saveDetails(purchase, kids);
  } catch (e) {
    console.error(e);
    // The client still plays the video from what was typed, so the buyer is never stuck.
    return NextResponse.json({ error: "We couldn't save these details to your order.", kids }, { status: 502 });
  }
  return NextResponse.json({ kids });
}
