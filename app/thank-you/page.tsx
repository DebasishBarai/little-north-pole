import Link from "next/link";
import { getPurchase, kidsFromPurchase, PRODUCTS } from "@/lib/polar";
import { PRICE } from "@/lib/pixel";
import PixelPurchase from "@/components/PixelPurchase";
import { SITE } from "@/lib/site";
import OrderDelivery from "@/components/OrderDelivery";
import { DRAFT_ID_RE } from "@/lib/draft";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your Santa video and letters · Little North Pole", robots: { index: false } };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grain min-h-screen">
      <div className="airmail h-2" />
      <div className="mx-auto max-w-3xl px-6 py-20">
        <Link href="/" className="font-display text-xl">Little North Pole</Link>
        <div className="mt-12">{children}</div>
        <p className="mt-16 flex gap-5 font-mono text-xs text-ink/50">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/refund">Refunds</Link>
        </p>
      </div>
    </main>
  );
}

function FindOrder({ note }: { note?: string }) {
  return (
    <Shell>
      <div className="label text-berry">Lost your letters?</div>
      <h1 className="mt-3 font-display text-4xl">Find your order</h1>
      {note && <p className="mt-4 text-lg text-berry">{note}</p>}
      <p className="mt-4 text-lg text-ink/70">
        Paste your order ID from your Polar receipt. Can&apos;t find it? Email <a className="underline" href={`mailto:${SITE.email}`}>{SITE.email}</a> and the elves will send your link.
      </p>
      <form className="mt-8 flex gap-3" action="/thank-you">
        <input name="order_id" className="field flex-1 !font-mono !text-lg" placeholder="Order ID" required />
        <button className="rounded-sm bg-berry px-5 font-mono text-sm font-bold uppercase tracking-[0.14em] text-snow">Find</button>
      </form>
    </Shell>
  );
}

export default async function ThankYou({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const id = (sp.checkout_id ?? sp.order_id ?? "").trim();
  if (!id) return <FindOrder />;

  const purchase = await getPurchase(id);
  if (!purchase) return <FindOrder note="We couldn't find that order. Double check the order ID." />;

  if (purchase.state !== "paid") {
    const failed = purchase.state === "failed";
    return (
      <Shell>
        {!failed && <meta httpEquiv="refresh" content="4" />}
        <div className="label text-berry">{failed ? "Payment didn't go through" : "Almost there"}</div>
        <h1 className="mt-3 font-display text-4xl">{failed ? "The sleigh couldn't take off." : "The elves are confirming your payment..."}</h1>
        <p className="mt-4 text-lg text-ink/70">
          {failed ? "No charge was made. You can head back and try again." : "This page refreshes by itself. It usually takes a few seconds."}
        </p>
        {failed && (
          <Link href="/#write" className="mt-8 inline-block rounded-sm bg-berry px-6 py-3 font-mono text-sm font-bold uppercase tracking-[0.14em] text-snow">
            Try again
          </Link>
        )}
      </Shell>
    );
  }

  const kids = (await kidsFromPurchase(purchase)) ?? [];
  // Photos added before checkout are kept in this browser under the draft id that rode along in the metadata.
  const draft = typeof purchase.metadata.draft === "string" && DRAFT_ID_RE.test(purchase.metadata.draft) ? purchase.metadata.draft : null;

  // Details are filled in before checkout now, so this goes straight to the clean downloads. Orders from
  // Dec 16 to 17, 2026 carried only names; for those OrderDelivery asks for the rest first.
  return (
    <Shell>
      <PixelPurchase id={purchase.id} value={purchase.productId === PRODUCTS.family ? PRICE.family : PRICE.single} />
      {kids.length ? (
        <OrderDelivery id={id} photoKey={draft ?? purchase.checkoutId ?? purchase.id} kids={kids} tips={<ElfTips />} />
      ) : (
        <>
          <div className="label text-berry">Payment received</div>
          <h1 className="mt-3 font-display text-4xl">Thank you! The elves need a hand with this one.</h1>
          <p className="mt-4 text-lg text-ink/70">
            We couldn&apos;t find the names on this order. Email <a className="underline" href={`mailto:${SITE.email}`}>{SITE.email}</a> and we&apos;ll sort it out quickly.
          </p>
        </>
      )}
    </Shell>
  );
}

function ElfTips() {
  return (
    <div className="mt-14 border-t-2 border-ink pt-8">
      <div className="label text-pine-2">Elf tips</div>
      <ul className="mt-4 space-y-3 text-lg leading-snug text-ink/80">
        <li>Play the video on the TV: cast it from your phone, or plug in a laptop. Watch their face when their name shows up on the Nice List.</li>
        <li>Print at <b>100% / actual size</b>. Turn off &ldquo;fit to page&rdquo; for the crispest borders.</li>
        <li>Cream or ivory cardstock makes it feel like real North Pole paper. Plain white works fine too.</li>
        <li>Hide the envelope somewhere fun: the mailbox, the tree, or next to the cookie plate on Christmas Eve.</li>
        <li>Spotted a typo? Reply to your receipt email with the fix and we&apos;ll send a corrected copy.</li>
      </ul>
    </div>
  );
}
