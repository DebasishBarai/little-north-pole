import { renderPack } from "@/lib/pdf";
import { samplePhoto } from "@/lib/fonts.generated";
import { hasDetails, Kid, SAMPLE_KID } from "@/lib/letter";
import { getPurchase, kidsFromPurchase } from "@/lib/polar";

export const runtime = "nodejs";
export const maxDuration = 30;

function pdfResponse(bytes: Uint8Array, filename: string, inline: boolean, cacheable = inline) {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
      "Cache-Control": cacheable ? "public, max-age=3600" : "private, no-store",
    },
  });
}

async function paidKids(id: string) {
  const purchase = await getPurchase(id);
  if (!purchase) return { error: new Response("We couldn't find that order.", { status: 404 }) };
  if (purchase.state !== "paid") return { error: new Response("This payment hasn't completed yet.", { status: 402 }) };
  const kids = await kidsFromPurchase(purchase);
  if (!kids) return { error: new Response("This order has no letter details. Please reply to your receipt email.", { status: 422 }) };
  if (!kids.every(hasDetails)) {
    return { error: new Response("Santa still needs a few details. Fill them in on your order page, then download the PDF.", { status: 409 }) };
  }
  return { kids };
}

const fileName = (kids: Kid[]) => `Letters-from-Santa-${kids.map((k) => k.name.replace(/[^A-Za-z0-9]/g, "")).filter(Boolean).join("-") || "Your-Child"}.pdf`;

// Photos arrive as JPEG data URLs made on the parent's device (640 px squares, usually under 200 KB).
const MAX_PHOTO_BYTES = 1_500_000;
function decodePhoto(value: unknown): Uint8Array | null {
  if (typeof value !== "string") return null;
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!m || m[1].length > (MAX_PHOTO_BYTES * 4) / 3 + 4) return null;
  const bytes = Uint8Array.from(Buffer.from(m[1], "base64"));
  // JPEG files start with FF D8 FF.
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? bytes : null;
}

export async function GET(req: Request) {
  const url = new URL(req.url);

  if (url.searchParams.get("sample") === "1") {
    const bytes = await renderPack([SAMPLE_KID], { sample: true, photos: [Uint8Array.from(Buffer.from(samplePhoto, "base64"))] });
    return pdfResponse(bytes, "Little-North-Pole-Sample.pdf", true);
  }

  const { kids, error } = await paidKids(url.searchParams.get("id") ?? "");
  if (error) return error;
  const bytes = await renderPack(kids);
  return pdfResponse(bytes, fileName(kids), url.searchParams.get("view") === "1");
}

// Same PDF, with the optional child photos the parent added on the order page. The photos are
// embedded in memory for this one response and never written anywhere or logged.
export async function POST(req: Request) {
  let body: { id?: unknown; photos?: unknown; view?: unknown };
  try {
    body = await req.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const { kids, error } = await paidKids(typeof body.id === "string" ? body.id.trim() : "");
  if (error) return error;
  const raw = Array.isArray(body.photos) ? body.photos.slice(0, kids.length) : [];
  let bytes: Uint8Array;
  try {
    bytes = await renderPack(kids, { photos: raw.map(decodePhoto) });
  } catch {
    // A photo pdf-lib can't read shouldn't cost them their printables.
    bytes = await renderPack(kids);
  }
  // Never cached anywhere: this response holds their child's photo.
  return pdfResponse(bytes, fileName(kids), body.view === true, false);
}
