"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import LetterSheet from "./LetterSheet";
import { EMAIL_RE, emptyKid, Kid, LIMITS, MAX_KIDS, SAMPLE_KID, validateKids } from "@/lib/letter";
import { once, PRICE, track, trackCustom } from "@/lib/pixel";
import { SAMPLE_PHOTO } from "@/lib/site";

// The live preview player (canvas renderer + soundtrack) is below the fold on phones,
// so its code and fonts load only when the preview is about to scroll into view.
const PreviewPlaceholder = () => <div className="aspect-video w-full rounded-md bg-[#081826] shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)]" />;
const VideoPlayer = dynamic(() => import("./VideoPlayer"), { ssr: false, loading: PreviewPlaceholder });

function useNearViewport<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") return setNear(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return [ref, near] as const;
}

// Funnel events. ViewContent fires when the form scrolls into view, FormStart on the first focus of a
// name field. Focusing a name field means the form is on screen, so FormStart always sends ViewContent
// first if the observer hasn't yet (e.g. the hero button focuses the field before the scroll finishes).
const viewContent = () =>
  once("ViewContent", () => track("ViewContent", { content_name: "Order form", content_type: "product", value: PRICE.single, currency: "USD" }));
const formStart = () => {
  viewContent();
  once("FormStart", () => trackCustom("FormStart"));
};

// Decoded once, only when the preview is about to show.
function useSamplePhoto(enabled: boolean) {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    if (!enabled || bmp) return;
    let live = true;
    fetch(SAMPLE_PHOTO)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => createImageBitmap(b))
      .then((b) => live && setBmp(b))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [enabled, bmp]);
  return bmp;
}

const SIBLING_PLACEHOLDERS = ["Emma", "Leo", "Ava", "Noah"];

// Cold ad traffic: only first names and an email before checkout. The good deed, wish, age, pet and
// the rest are asked for on the thank-you page, after payment.
export default function OrderForm() {
  const [kids, setKids] = useState<Kid[]>([emptyKid()]);
  const [active, setActive] = useState(0);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"video" | "letter">("video");
  const [previewRef, previewNear] = useNearViewport<HTMLDivElement>();
  const formRef = useRef<HTMLDivElement>(null);

  const kid = kids[active] ?? kids[0];
  const family = kids.length > 1;
  const price = family ? PRICE.family : PRICE.single;

  // Only the name is typed before checkout, so the preview fills in the rest from the sample.
  // The sample (Emma) shows off the optional photo with a stand-in. Once they type a name the
  // preview is theirs, and their own photo is added after checkout.
  const isSample = !kid.name && active === 0;
  const samplePhoto = useSamplePhoto(previewNear || view === "letter");

  const previewKid: Kid = kid.name
    ? { ...emptyKid(), name: kid.name, deed: SAMPLE_KID.deed, wish: SAMPLE_KID.wish }
    : active === 0
      ? SAMPLE_KID
      : { ...SAMPLE_KID, name: "Leo", age: "4", deed: "shared your favorite truck with a new friend at preschool", goal: "", wish: "a dinosaur that roars", pet: "" };

  useEffect(() => {
    const el = formRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Counts once the top of the form is in the upper three quarters of the screen.
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        viewContent();
        io.disconnect();
      },
      { rootMargin: "0px 0px -25% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const setName = (i: number, value: string) => {
    setError("");
    setKids((ks) => ks.map((k, j) => (j === i ? { ...k, name: value } : k)));
  };

  const addKid = () => {
    if (kids.length >= MAX_KIDS) return;
    const i = kids.length;
    setKids((ks) => [...ks, emptyKid()]);
    setActive(i);
    requestAnimationFrame(() => document.getElementById(`kid-name-${i}`)?.focus());
  };

  const removeKid = (i: number) => {
    setKids((ks) => ks.filter((_, j) => j !== i));
    setActive(0);
  };

  async function checkout() {
    const { error } = validateKids(kids, { requireDetails: false });
    if (error) {
      setError(error);
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError("Please add your email so we can send your receipt and download link.");
      return;
    }
    setBusy(true);
    setError("");
    // Fire as soon as the buyer commits, so the pixel request is already out while
    // the checkout session is being created and before the page navigates away.
    track("InitiateCheckout", { value: price, currency: "USD", num_items: 1 });
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kids: kids.map((k) => ({ name: k.name })), email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Something went wrong.");
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      {/* form */}
      <div ref={formRef}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            checkout();
          }}
          className="grid gap-y-6"
        >
          {kids.map((k, i) => (
            <div key={i}>
              <div className="flex items-baseline justify-between gap-4">
                <label htmlFor={i === 0 ? "kid-name" : `kid-name-${i}`} className="label text-pine-2">
                  {family ? `Child ${i + 1} · first name` : "Your child's first name"}
                </label>
                {family && (
                  <button type="button" onClick={() => removeKid(i)} className="font-mono text-xs font-bold text-berry" aria-label={`Remove ${k.name || `child ${i + 1}`}`}>
                    Remove
                  </button>
                )}
              </div>
              <input
                id={i === 0 ? "kid-name" : `kid-name-${i}`}
                className="field"
                value={k.name}
                maxLength={LIMITS.name}
                autoComplete="off"
                autoCapitalize="words"
                enterKeyHint="next"
                placeholder={SIBLING_PLACEHOLDERS[i]}
                onFocus={() => {
                  setActive(i);
                  formStart();
                }}
                onChange={(e) => setName(i, e.target.value)}
              />
            </div>
          ))}
          {kids.length < MAX_KIDS && (
            <button
              type="button"
              onClick={addKid}
              className="-mt-1 justify-self-start rounded-full border-2 border-dashed border-berry/50 px-4 py-1.5 font-mono text-sm font-bold text-berry hover:border-berry"
            >
              + Add a sibling {kids.length === 1 && <span className="font-normal opacity-75">(+${PRICE.family - PRICE.single})</span>}
            </button>
          )}
          <label className="block">
            <span className="label text-pine-2">
              Your email <span className="ml-2 font-normal normal-case tracking-normal text-ink/45">for your receipt and download link</span>
            </span>
            <input
              className="field"
              type="email"
              inputMode="email"
              autoComplete="email"
              enterKeyHint="go"
              value={email}
              placeholder="you@example.com"
              onChange={(e) => {
                setError("");
                setEmail(e.target.value);
              }}
            />
          </label>

          <div className="mt-4 rounded-sm border-2 border-ink bg-snow p-5 shadow-[6px_6px_0_var(--color-ink)]">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="label text-berry">{family ? `Sibling pack · ${kids.length} children` : "Single pack"}</div>
                <div className="mt-1 text-[15px] leading-snug text-ink/70">
                  {family ? `${kids.length} Santa videos, ${kids.length} letters, certificates and envelopes + the Nice List page` : "Santa video + letter, certificate, envelope and the Nice List page"}
                </div>
              </div>
              <div className="font-display text-4xl leading-none">${price}</div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="mt-5 w-full rounded-sm bg-berry px-6 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.14em] text-snow transition hover:bg-berry-deep disabled:opacity-60"
            >
              {busy ? "Opening the mail slot..." : `Send to Santa's desk · $${price}`}
            </button>
            <p className="mt-2 text-center font-mono text-[11px] text-ink/50">Secure checkout by Polar · US sales tax, if any, is added there</p>
            {error && (
              <p role="alert" className="mt-3 text-[15px] text-berry">
                {error}
              </p>
            )}
            <p className="mt-3 text-center text-[13px] text-ink/55">Right after checkout, tell Santa their good deed and wish, and add their photo if you like. Then watch and download tonight.</p>
          </div>
        </form>
      </div>

      {/* live preview */}
      <div className="lg:sticky lg:top-8 lg:self-start">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex gap-1 rounded-full border-2 border-ink/15 p-1">
            {(["video", "letter"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-full px-4 py-1 font-mono text-xs font-bold uppercase tracking-[0.14em] transition ${view === v ? "bg-ink text-snow" : "text-ink/60 hover:text-ink"}`}
              >
                {v === "video" ? "Santa video" : "Letter"}
              </button>
            ))}
          </div>
          <span className="font-hand text-xl text-berry">updates as you type ↓</span>
        </div>
        {view === "video" ? (
          <div ref={previewRef}>{previewNear ? <VideoPlayer kid={previewKid} photo={isSample ? samplePhoto : null} watermark posterAt={11.5} /> : <PreviewPlaceholder />}</div>
        ) : (
          <div className="rotate-[1.2deg]">
            <LetterSheet kid={previewKid} variant={active} watermark photo={isSample ? SAMPLE_PHOTO : null} />
          </div>
        )}
      </div>
    </div>
  );
}
