import type { Metadata } from "next";
import Link from "next/link";
import CheckoutForm from "@/components/CheckoutForm";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: `Checkout · ${SITE.name}`, robots: { index: false } };

export default function CheckoutPage() {
  return (
    <main className="grain min-h-screen">
      <div className="airmail h-2" />
      <div className="mx-auto max-w-5xl px-5 pb-16 pt-6 sm:px-6 sm:pt-10">
        <Link href="/" className="font-display text-xl">
          {SITE.name}
        </Link>
        <div className="mt-6">
          <CheckoutForm />
        </div>
        <p className="mt-14 flex gap-5 font-mono text-xs text-ink/50">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/refund">Refunds</Link>
        </p>
      </div>
    </main>
  );
}
