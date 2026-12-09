"use client";
import { useEffect } from "react";
import { PIXEL_ID, track } from "@/lib/pixel";

// Fires Purchase once per order, even if the buyer refreshes or comes back to their bookmarked page.
export default function PixelPurchase({ id, value }: { id: string; value: number }) {
  useEffect(() => {
    if (!PIXEL_ID) return;
    const key = `lnp_purchase_${id}`;
    let seen = false;
    try {
      seen = localStorage.getItem(key) === "1";
    } catch {}
    if (seen) return;

    let tries = 0;
    const fire = () => {
      const fbq = (window as unknown as { fbq?: unknown }).fbq;
      if (!fbq) {
        if (tries++ < 40) setTimeout(fire, 250);
        return;
      }
      track("Purchase", { value, currency: "USD", content_type: "product", num_items: 1 }, id);
      try {
        localStorage.setItem(key, "1");
      } catch {}
    };
    fire();
  }, [id, value]);
  return null;
}
