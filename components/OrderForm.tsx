"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import LetterSheet from "./LetterSheet";
import PhotoPicker from "./PhotoPicker";
import { CertificateMini, EnvelopeMini, NiceListMini } from "./PackPages";
import PreviewMark from "./PreviewMark";
import { DETAIL_INPUTS, FieldInput, IdeaChips, ideaFor, type IdeaKey } from "./KidFields";
import { christmasYear, EMAIL_RE, emptyKid, Kid, LIMITS, MAX_KIDS, SAMPLE_KID, validateKids, withDefaults } from "@/lib/letter";
import { saveSession } from "@/lib/checkout";
import { loadDraft, saveDraft, startDraft, type Confirmed } from "@/lib/draft";
import { deletePhoto, loadPhoto, savePhoto } from "@/lib/photo";
import { once, PRICE, track, trackCustom } from "@/lib/pixel";
import { PREVIEW_MARK, SAMPLE_PHOTO } from "@/lib/site";

// The player (canvas renderer + soundtrack) is below the fold on phones,
// so its code and fonts load only when the preview is about to scroll into view.
const PreviewPlaceholder = () => <div className="aspect-video w-full rounded-md bg-[#081826] shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)]" />;
const VideoPlayer = dynamic(() => import("./VideoPlayer"), { ssr: false, loading: PreviewPlaceholder });

// Becomes true once the element is near the screen, and stays true. A callback ref, so it keeps working
// when the element is swapped: the live preview's box is unmounted while the preview page shows (for
// example after coming back from checkout, which reopens the preview page) and a new one is mounted on
// "Edit details". An observer set up once in an effect kept watching the old, removed box, so the new
// one never loaded the player and stayed a blank dark box.
function useNearViewport<T extends Element>() {
  const [near, setNear] = useState(false);
  const ioRef = useRef<IntersectionObserver | null>(null);
  const ref = useCallback(
    (el: T | null) => {
      ioRef.current?.disconnect();
      ioRef.current = null;
      if (!el || near) return;
      if (typeof IntersectionObserver === "undefined") return setNear(true);
      const io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          setNear(true);
          io.disconnect();
        },
        { rootMargin: "600px 0px" }
      );
      io.observe(el);
      ioRef.current = io;
    },
    [near]
  );
  return [ref, near] as const;
}

// Funnel events. ViewContent fires when the form scrolls into view, FormStart on the first focus of a
// field. Focusing a field means the form is on screen, so FormStart always sends ViewContent first if
// the observer hasn't yet (e.g. the hero button focuses the field before the scroll finishes).
// AddToCart fires when their preview is made, InitiateCheckout when they tap download.
const viewContent = () =>
  once("ViewContent", () => track("ViewContent", { content_name: "Order form", content_type: "product", value: PRICE.single, currency: "USD" }));
const formStart = () => {
  viewContent();
  once("FormStart", () => trackCustom("FormStart"));
};

// Decoded once, only when the sample preview is about to show.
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

// Optional photos for the order in progress, one per child, kept only in this browser (IndexedDB)
// under the draft id. The order page reads them back with the same id after payment.
function useDraftPhotos(draftId: string | null) {
  const [photos, setPhotos] = useState<(Blob | null)[]>([]);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  useEffect(() => {
    if (!draftId) return;
    let live = true;
    Promise.all(Array.from({ length: MAX_KIDS }, (_, i) => loadPhoto(draftId, i))).then((found) => live && setPhotos(found));
    return () => {
      live = false;
    };
  }, [draftId]);

  const setPhoto = useCallback(
    (i: number, photo: Blob | null) => {
      const next = [...photosRef.current];
      while (next.length <= i) next.push(null);
      next[i] = photo;
      setPhotos(next);
      if (!draftId) return;
      if (photo) savePhoto(draftId, i, photo);
      else deletePhoto(draftId, i);
    },
    [draftId]
  );

  // A sibling was removed: everyone after them moves up one, photos included.
  const removeAt = useCallback(
    (i: number) => {
      const next = photosRef.current.filter((_, j) => j !== i);
      setPhotos(next);
      if (!draftId) return;
      for (let j = 0; j < MAX_KIDS; j++) {
        const p = next[j];
        if (p) savePhoto(draftId, j, p);
        else deletePhoto(draftId, j);
      }
    },
    [draftId]
  );

  const urls = useMemo(() => photos.map((p) => (p ? URL.createObjectURL(p) : null)), [photos]);
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls]);

  // Small (640 px), so they're left to the garbage collector rather than closed mid-frame.
  const [bitmaps, setBitmaps] = useState<(ImageBitmap | null)[]>([]);
  useEffect(() => {
    let live = true;
    Promise.all(photos.map((p) => (p ? createImageBitmap(p).catch(() => null) : null))).then((b) => live && setBitmaps(b));
    return () => {
      live = false;
    };
  }, [photos]);

  return { urls, bitmaps, setPhoto, removeAt };
}

const SIBLING_PLACEHOLDERS = ["Emma", "Leo", "Ava", "Noah"];
const SAMPLE_SIBLING: Kid = { ...SAMPLE_KID, name: "Leo", age: "4", deed: "shared your favorite truck with a new friend at preschool", goal: "", wish: "a dinosaur that roars", pet: "" };
const listNames = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] ?? "your little one");

// A new child starts with a good deed and wish idea already filled in (rotated, so siblings differ),
// so the whole preview can open as soon as their first name is typed.
const startKid = (i: number): Kid => ({ ...emptyKid(), deed: ideaFor("deed", i), wish: ideaFor("wish", i) });
const unconfirmed = (): Confirmed => ({ deed: false, wish: false });
// Has the parent put anything of their own in? The pre-filled ideas don't count until they pick or type.
const hasOwnInput = (k: Kid, c?: Confirmed) =>
  Boolean(
    k.name.trim() || k.age.trim() || k.goal.trim() || k.pet.trim() || k.city.trim() || (c?.deed && k.deed.trim()) || (c?.wish && k.wish.trim())
  );
const isConfirmed = (k: Kid, c?: Confirmed) => Boolean(c?.deed && c?.wish && k.deed.trim() && k.wish.trim());

// While they type, the live preview shows the sample until they start, then fills a missing name from it.
function fillFromSample(k: Kid, i: number, c?: Confirmed): Kid {
  if (i === 0 && !hasOwnInput(k, c)) return SAMPLE_KID;
  const s = i === 0 ? SAMPLE_KID : SAMPLE_SIBLING;
  return { ...withDefaults(k), name: k.name.trim() || s.name };
}

// One printable page in the preview, with the preview watermark when PREVIEW_MARK is on.
function PreviewPage({ children, className = "", caption }: { children: ReactNode; className?: string; caption: string }) {
  return (
    <figure className={className}>
      <div className="relative shadow-[0_20px_40px_-18px_rgba(20,20,10,.45)]" style={{ containerType: "inline-size" }}>
        {children}
        {PREVIEW_MARK && <PreviewMark />}
      </div>
      <figcaption className="mt-3 font-mono text-xs font-bold uppercase tracking-[0.12em] text-ink/55">{caption}</figcaption>
    </figure>
  );
}

// Step 1: they type a first name (the good deed and wish come pre-filled with ideas to keep or change,
// plus optionally a photo, age, pet, hometown).
// Step 2: they watch their whole video and see every printable page (unmarked unless PREVIEW_MARK).
// Step 3: tapping download asks them to confirm any good deed or wish they haven't picked or typed,
// then opens our checkout page (app/checkout). The clean MP4 and PDF are on the order page,
// which only shows them once Polar confirms the payment (see app/thank-you and app/api/pdf).
export default function OrderForm() {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [kids, setKids] = useState<Kid[]>([startKid(0)]);
  const [ok, setOk] = useState<Confirmed[]>([unconfirmed()]);
  // Children whose good deed and wish are being confirmed above Download (fixed when asked, so a block
  // doesn't vanish mid-edit).
  const [confirming, setConfirming] = useState<number[]>([]);
  const [confirmError, setConfirmError] = useState("");
  const confirmRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<"form" | "preview">("form");
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Required before Download. Sent once to our checkout route, which hands it to Polar so the checkout page
  // opens with the email already filled in. Kept only in this page's memory, not saved in the draft.
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [view, setView] = useState<"video" | "letter">("video");
  const [previewRef, previewNear] = useNearViewport<HTMLDivElement>();
  const formRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const { urls: photoUrls, bitmaps, setPhoto, removeAt } = useDraftPhotos(draftId);

  const kid = kids[active] ?? kids[0];
  const family = kids.length > 1;
  const price = family ? PRICE.family : PRICE.single;
  const names = kids.map((k) => k.name.trim()).filter(Boolean);

  const ownPhoto = bitmaps[active] ?? null;
  const isSample = active === 0 && !hasOwnInput(kid, ok[active]) && !ownPhoto;
  const samplePhoto = useSamplePhoto(isSample && (previewNear || view === "letter"));
  const previewKid = fillFromSample(kid, active, ok[active]);

  // Pick up an order in progress (after a reload, or coming back from checkout).
  useEffect(() => {
    const saved = loadDraft();
    const d = saved ?? startDraft([startKid(0)]);
    setDraftId(d.id);
    // Drafts from before the ideas were pre-filled: what they typed counts as confirmed, gaps get an idea.
    const restoredOk = !saved
      ? [unconfirmed()]
      : d.ok && d.ok.length === d.kids.length
        ? d.ok
        : d.kids.map((k) => ({ deed: Boolean(k.deed.trim()), wish: Boolean(k.wish.trim()) }));
    setKids(d.kids.map((k, i) => ({ ...k, deed: k.deed || ideaFor("deed", i), wish: k.wish || ideaFor("wish", i) })));
    setOk(restoredOk);
    const back = new URLSearchParams(window.location.search).get("preview") === "1";
    if (back && !validateKids(d.kids, { requireDetails: false }).error) setStage("preview");
    // Back from checkout with the browser's back button: the page can come from the cache with the button still busy.
    const onShow = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useEffect(() => {
    if (draftId && kids.some((k, i) => hasOwnInput(k, ok[i]))) saveDraft({ id: draftId, kids, at: Date.now(), ok });
  }, [draftId, kids, ok]);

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

  const update = (i: number, key: keyof Kid, value: string) => {
    setError("");
    setConfirmError("");
    setKids((ks) => ks.map((k, j) => (j === i ? { ...k, [key]: value } : k)));
    // Typing in, or picking, a good deed or wish counts as the parent's own choice.
    if (key === "deed" || key === "wish") setOk((cs) => cs.map((c, j) => (j === i ? { ...c, [key]: true } : c)));
  };

  const addKid = () => {
    if (kids.length >= MAX_KIDS) return;
    const i = kids.length;
    setKids((ks) => [...ks, startKid(i)]);
    setOk((cs) => [...cs, unconfirmed()]);
    setActive(i);
    requestAnimationFrame(() => document.getElementById(`kid-name-${i}`)?.focus());
  };

  const removeKid = (i: number) => {
    setKids((ks) => ks.filter((_, j) => j !== i));
    setOk((cs) => cs.filter((_, j) => j !== i));
    removeAt(i);
    setActive(0);
  };

  const toTop = () => requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ block: "start" }));

  // Only first names are needed to watch: a missing good deed or wish plays with a friendly default.
  function showPreview() {
    const { error } = validateKids(kids, { requireDetails: false });
    if (error) {
      setError(error);
      return;
    }
    setError("");
    setActive(0);
    setView("video");
    setStage("preview");
    once("AddToCart", () => track("AddToCart", { value: price, currency: "USD", content_type: "product", num_items: 1 }));
    toTop();
  }

  function edit() {
    setStage("form");
    setError("");
    setConfirming([]);
    setConfirmError("");
    history.replaceState(null, "", "/#write");
    toTop();
  }

  async function checkout(confirmedNow = false) {
    const names = validateKids(kids, { requireDetails: false });
    if (names.error) {
      setStage("form");
      setError(names.error);
      return;
    }
    // The email is required, and checked first so they fix it next to the button they tapped.
    const mail = email.trim();
    if (!mail || !EMAIL_RE.test(mail)) {
      setEmailError(mail ? "That email doesn't look right. Please check it." : "Please enter your email. Your receipt goes there.");
      // After the next paint: the confirm block above the field may be closing and would shift it.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const field = document.getElementById("buyer-email");
          field?.scrollIntoView({ block: "center" });
          field?.focus({ preventScroll: true });
        })
      );
      return;
    }
    // Any good deed or wish still on its pre-filled idea (or emptied) is confirmed above Download first.
    const todo = kids.map((k, i) => i).filter((i) => !isConfirmed(kids[i], ok[i]));
    if (!confirmedNow && todo.length) {
      setConfirming(todo);
      setConfirmError("");
      setActive(todo[0]);
      setView("video");
      setStage("preview");
      requestAnimationFrame(() => requestAnimationFrame(() => confirmRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })));
      return;
    }
    const { error } = validateKids(kids);
    if (error) {
      setConfirmError(error);
      return;
    }
    setBusy(true);
    setError("");
    // Fire as soon as the buyer commits, so the pixel request is already out while
    // the checkout session is being created and before the page navigates away.
    once("AddToCart", () => track("AddToCart", { value: price, currency: "USD", content_type: "product", num_items: 1 }));
    track("InitiateCheckout", { value: price, currency: "USD", num_items: 1 });
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kids, draft: draftId, email: mail }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Something went wrong.");
      const own = typeof data.secret === "string" && saveSession({ secret: data.secret, url: data.url, sandbox: Boolean(data.sandbox), country: data.country ?? null });
      if (own) {
        // So the browser's back button returns to their preview, not an empty form.
        history.replaceState(null, "", "/?preview=1#write");
        window.location.href = "/checkout";
      } else {
        // No storage in this browser: Polar's own page needs none.
        window.location.href = data.url;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  function confirmAndDownload() {
    const { error } = validateKids(confirming.map((i) => kids[i]));
    if (error) {
      setConfirmError(error);
      return;
    }
    setOk((cs) => cs.map((c, i) => (confirming.includes(i) ? { deed: true, wish: true } : c)));
    setConfirming([]);
    checkout(true);
  }

  // The Download card shows once every child has a first name.
  const ready = !validateKids(kids, { requireDetails: false }).error;

  const optionalInputs = DETAIL_INPUTS.filter((f) => f.optional);
  const requiredInputs = DETAIL_INPUTS.filter((f) => !f.optional);

  const packLine = family
    ? `${kids.length} Santa videos, ${kids.length} letters, certificates and envelopes + the Nice List page`
    : "Santa video + letter, certificate, envelope and the Nice List page";

  // One purchase covers the video(s) and every printable page. The button names the price, because the
  // next page asks for a card and a bare "Download" made that a surprise.
  // The card shows on the preview page, and on the form under the live preview once every
  // child has a first name, so they can buy without opening the preview first.
  const downloadLabel = busy ? "Opening secure payment..." : `Pay $${price} and download`;
  const unlock = (
    <div className="rounded-sm border-2 border-ink bg-snow p-5 shadow-[6px_6px_0_var(--color-ink)]">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="label text-berry">{family ? `Sibling pack · ${kids.length} children` : "Single pack"}</div>
          <div className="mt-1 text-[15px] leading-snug text-ink/70">{packLine}</div>
        </div>
        <div className="font-display text-4xl leading-none">${price}</div>
      </div>
      <label htmlFor="buyer-email" className="label mt-5 block text-pine-2">
        Your email <span className="font-normal normal-case tracking-normal text-ink/45">for your receipt</span>
      </label>
      <input
        id="buyer-email"
        type="email"
        required
        aria-required="true"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={254}
        className="field"
        placeholder="you@example.com"
        value={email}
        aria-invalid={Boolean(emailError)}
        aria-describedby={emailError ? "buyer-email-error" : undefined}
        onChange={(e) => {
          setEmail(e.target.value);
          setEmailError("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            checkout();
          }
        }}
      />
      {emailError && (
        <p id="buyer-email-error" role="alert" className="mt-1.5 text-[14px] text-berry">
          {emailError}
        </p>
      )}
      <button
        type="button"
        onClick={() => checkout()}
        disabled={busy}
        className="mt-5 w-full rounded-sm bg-berry px-6 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.12em] text-snow transition hover:bg-berry-deep disabled:opacity-60"
      >
        {downloadLabel}
      </button>
      <p className="mt-3 text-center text-[15px] text-ink/75">
        Not happy with it? Full refund within 14 days.{" "}
        <a href="/refund" target="_blank" className="underline underline-offset-2 hover:text-ink">
          Refund policy
        </a>
      </p>
      <p className="mt-2 text-center font-mono text-[11px] text-ink/50">Secure card payment on the next page · Tax included</p>
      {error && (
        <p role="alert" className="mt-3 text-[15px] text-berry">
          {error}
        </p>
      )}
      <p className="mt-3 text-center text-[13px] text-ink/55">
        Right after checkout you come back here to download the video (MP4) and the printable PDF{PREVIEW_MARK ? ", with no watermark" : ""}.
      </p>
    </div>
  );

  if (stage === "preview") {
    const k = kids[active] ?? kids[0];
    return (
      <div ref={sectionRef} className="mx-auto max-w-3xl scroll-mt-4">
        <button type="button" onClick={edit} className="font-mono text-sm font-bold text-ink/60 underline underline-offset-4 hover:text-ink">
          ← Edit details
        </button>
        <div className="label mt-6 text-berry">Your preview is ready</div>
        <h3 className="mt-2 font-display text-3xl leading-tight sm:text-4xl">Santa&apos;s video for {listNames(names)}</h3>
        <p className="mt-3 text-lg text-ink/70">Press play with the sound on. This is the whole video, and every printable page is below.{PREVIEW_MARK && " The Preview watermark is gone from the ones you download."}</p>

        {family && (
          <div className="mt-6 flex flex-wrap gap-2">
            {kids.map((c, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setActive(i)}
                className={`rounded-full border-2 px-4 py-1.5 font-mono text-sm font-bold ${i === active ? "border-ink bg-ink text-snow" : "border-ink/25 text-ink/70"}`}
              >
                {c.name.trim()}&apos;s video
              </button>
            ))}
          </div>
        )}

        <div className="mt-6">
          <VideoPlayer key={active} kid={withDefaults(k)} photo={bitmaps[active] ?? null} watermark={PREVIEW_MARK} posterAt={11.5} />
        </div>

        {confirming.length > 0 && (
          <div ref={confirmRef} className="mt-8 scroll-mt-4 rounded-sm border-2 border-berry bg-snow p-5 shadow-[6px_6px_0_var(--color-berry)]">
            <div className="label text-berry">One last look before you download</div>
            <div className="mt-4 grid gap-y-8">
              {confirming.map((i) => {
                const c = kids[i];
                const name = c.name.trim();
                return (
                  <div key={i} className="grid grid-cols-2 gap-x-6 gap-y-6">
                    <p className="col-span-2 font-display text-2xl leading-tight">
                      Is this right for {name}? <span className="block text-lg text-ink/65">It shows on screen in the video, and in the letter.</span>
                    </p>
                    {requiredInputs.map((f) => (
                      <div key={f.key} className="col-span-2">
                        <FieldInput f={f} kid={c} i={i} onFocus={() => setActive(i)} onChange={(key, value) => update(i, key, value)} />
                        <IdeaChips ideaKey={f.key as IdeaKey} value={c[f.key]} onPick={(idea) => (setActive(i), update(i, f.key, idea))} />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={confirmAndDownload}
              disabled={busy}
              className="mt-6 w-full rounded-sm bg-berry px-6 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.12em] text-snow transition hover:bg-berry-deep disabled:opacity-60"
            >
              {busy ? "Opening secure payment..." : `Looks good, pay $${price}`}
            </button>
            {confirmError && (
              <p role="alert" className="mt-3 text-[15px] text-berry">
                {confirmError}
              </p>
            )}
          </div>
        )}

        <div className="mt-8">{unlock}</div>

        <div className="label mt-14 text-pine-2">{family ? `${k.name.trim()}'s printables` : "And the printables"}</div>
        <p className="mt-2 text-[15px] text-ink/60">Every page in the PDF, made for {k.name.trim()}. Print them tonight.</p>
        <div className="mt-6 grid grid-cols-2 items-start gap-x-5 gap-y-8 sm:gap-x-8" onContextMenu={(e) => e.preventDefault()}>
          <PreviewPage caption="Letter from Santa" className="-rotate-1">
            <LetterSheet kid={k} variant={active} photo={photoUrls[active] ?? null} />
          </PreviewPage>
          <PreviewPage caption="The Nice List, page 1,224" className="rotate-1">
            <NiceListMini name={k.name.trim()} city={k.city.trim() || "Home Sweet Home"} />
          </PreviewPage>
          <PreviewPage caption="Nice List certificate" className="rotate-1">
            <CertificateMini name={k.name.trim()} year={christmasYear()} photo={photoUrls[active] ?? undefined} />
          </PreviewPage>
          <PreviewPage caption="North Pole envelope" className="-rotate-1">
            <EnvelopeMini name={k.name.trim()} city={k.city.trim() || "The Best House on the Block"} />
          </PreviewPage>
        </div>

        <button
          type="button"
          onClick={() => checkout()}
          disabled={busy}
          className="mt-8 w-full rounded-sm bg-berry px-6 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.12em] text-snow shadow-[5px_5px_0_var(--color-ink)] transition hover:bg-berry-deep disabled:opacity-60"
        >
          {downloadLabel}
        </button>
        <p className="mt-2 text-center text-[14px] text-ink/60">
          ${price} for {family ? "all their videos" : "the video"} and every printable page
        </p>
      </div>
    );
  }

  const firstName = !family ? names[0] ?? "" : "";

  return (
    <div ref={sectionRef} className="grid scroll-mt-4 gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      {/* form */}
      <div ref={formRef}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            showPreview();
          }}
          className="grid gap-y-8"
        >
          {kids.map((k, i) => {
            const focus = () => {
              setActive(i);
              formStart();
            };
            return (
              <fieldset key={i} className={family ? "rounded-sm border-2 border-ink/15 p-4 sm:p-5" : ""}>
                <legend className="sr-only">About {k.name || `child ${i + 1}`}</legend>
                <div className="grid grid-cols-2 gap-x-6 gap-y-6">
                  <div className="col-span-2">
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
                      onFocus={focus}
                      onChange={(e) => update(i, "name", e.target.value)}
                    />
                    {i === 0 && <span className="mt-1.5 block text-[15px] italic leading-snug text-ink/60">Their name is all you need to watch the video.</span>}
                  </div>
                  {requiredInputs.map((f) => (
                    <div key={f.key} className="col-span-2">
                      <FieldInput f={f} kid={k} i={i} onFocus={focus} onChange={(key, value) => update(i, key, value)} />
                      <IdeaChips ideaKey={f.key as IdeaKey} value={k[f.key]} onPick={(idea) => (focus(), update(i, f.key, idea))} />
                    </div>
                  ))}
                  <details className="group col-span-2" open={optionalInputs.some((f) => k[f.key]) || Boolean(photoUrls[i])}>
                    <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-2 font-mono text-sm font-bold text-berry">
                      <span className="inline-block transition group-open:rotate-45">+</span>
                      Add a photo, age, pet or hometown
                      <span className="font-normal text-ink/45">optional</span>
                    </summary>
                    <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6">
                      <div className="col-span-2">
                        <PhotoPicker name={k.name.trim() || "your child"} url={photoUrls[i] ?? null} onChange={(p) => setPhoto(i, p)} />
                      </div>
                      {optionalInputs.map((f) => (
                        <FieldInput key={f.key} f={f} kid={k} i={i} onFocus={focus} onChange={(key, value) => update(i, key, value)} />
                      ))}
                    </div>
                  </details>
                </div>
              </fieldset>
            );
          })}
          {kids.length < MAX_KIDS && (
            <button
              type="button"
              onClick={addKid}
              className="-mt-3 justify-self-start rounded-full border-2 border-dashed border-berry/50 px-4 py-1.5 font-mono text-sm font-bold text-berry hover:border-berry"
            >
              + Add a sibling {kids.length === 1 && <span className="font-normal opacity-75">(+${PRICE.family - PRICE.single})</span>}
            </button>
          )}

          <div>
            <button
              type="submit"
              className="w-full rounded-sm bg-berry px-6 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.12em] text-snow shadow-[5px_5px_0_var(--color-ink)] transition hover:bg-berry-deep"
            >
              {family ? "See their Santa videos" : firstName ? `See ${firstName}'s Santa video` : "See the Santa video"}
            </button>
            {error && !ready && (
              <p role="alert" className="mt-3 text-[15px] text-berry">
                {error}
              </p>
            )}
            <p className="mt-3 text-center text-[14px] text-ink/60">Free preview. You pay ${price} only when you download the video and printables.</p>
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
          <div ref={previewRef}>
            {previewNear ? <VideoPlayer kid={previewKid} photo={ownPhoto ?? (isSample ? samplePhoto : null)} watermark={PREVIEW_MARK} posterAt={11.5} /> : <PreviewPlaceholder />}
          </div>
        ) : (
          <div className="rotate-[1.2deg]">
            <LetterSheet kid={previewKid} variant={active} watermark={PREVIEW_MARK} photo={photoUrls[active] ?? (isSample ? SAMPLE_PHOTO : null)} />
          </div>
        )}
        {ready && <div className="mt-8">{unlock}</div>}
      </div>
    </div>
  );
}
