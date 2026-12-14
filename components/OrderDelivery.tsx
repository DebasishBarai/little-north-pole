"use client";
import { useState, type ReactNode } from "react";
import { DETAIL_FIELDS, hasDetails, Kid, KidDetails, LIMITS } from "@/lib/letter";
import OrderVideos from "./OrderVideos";

type FieldDef = { key: keyof KidDetails; label: (name: string) => string; examples: string[]; hint?: string; optional?: boolean; half?: boolean };

// Friendly examples shown as placeholders. Each child gets a different one so siblings don't look copied.
const FIELDS: FieldDef[] = [
  {
    key: "deed",
    label: (n) => `One good thing ${n} did this year`,
    examples: ["helped Grandma carry the groceries", "shared a favorite toy with a new friend", "was brave at the doctor's office", "helped set the table every night"],
    hint: "Write it the way Santa would say it to them. Start with a word like helped, shared, tried or was brave.",
  },
  {
    key: "wish",
    label: (n) => `What ${n} is wishing for`,
    examples: ["a sparkly purple bike with a bell", "a dinosaur that roars", "a big box of art supplies", "a telescope to look at the stars"],
  },
  { key: "age", label: () => "Age", examples: ["6", "4", "8", "5"], half: true, optional: true },
  { key: "pet", label: () => "Pet's name", examples: ["Biscuit", "Pickles", "Mittens", "Nugget"], half: true, optional: true },
  {
    key: "goal",
    label: () => "Something they're working on",
    examples: ["being brave at the dentist", "tying your own shoes", "reading a book before bed", "sharing your toys"],
    optional: true,
  },
  { key: "city", label: () => "Hometown", examples: ["Austin, Texas", "Leeds, England", "Toronto, Ontario", "Denver, Colorado"], optional: true },
];

const listNames = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] ?? "your little one");

const pickDetails = (k: Kid) => Object.fromEntries(DETAIL_FIELDS.map((f) => [f, k[f]])) as KidDetails;

function DetailsForm({ id, kids: initial, onDone }: { id: string; kids: Kid[]; onDone: (kids: Kid[], saved: boolean) => void }) {
  const [kids, setKids] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const names = kids.map((k) => k.name);

  const update = (i: number, key: keyof KidDetails, value: string) => {
    setError("");
    setKids((ks) => ks.map((k, j) => (j === i ? { ...k, [key]: key === "age" ? value.replace(/\D/g, "").slice(0, 2) : value } : k)));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const missing = kids.find((k) => !k.deed.trim() || !k.wish.trim());
    if (missing) {
      const who = kids.length > 1 ? `${missing.name}: ` : "";
      setError(`${who}please add ${!missing.deed.trim() ? "one good thing they did this year" : "what they are wishing for"}.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, kids: kids.map(pickDetails) }),
      });
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.kids)) return onDone(data.kids, res.ok);
      throw new Error(data.error || "Something went wrong. Please try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="label text-berry">Payment received · one last step</div>
      <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">Tell Santa about {listNames(names)}.</h1>
      <p className="mt-4 text-lg text-ink/70">
        Santa uses these in the video and the letter. The more specific the good deed, the more magical it gets. Takes about a minute.
      </p>

      {kids.map((kid, i) => (
        <fieldset key={i} className="mt-10 border-t-2 border-ink pt-6">
          <legend className="sr-only">About {kid.name}</legend>
          {kids.length > 1 && (
            <div aria-hidden className="mb-4 font-display text-2xl">
              {kid.name}
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-6 gap-y-6">
            {FIELDS.map((f) => (
              <label key={f.key} className={f.half ? "col-span-1" : "col-span-2"}>
                <span className="label text-pine-2">
                  {f.label(kid.name)}
                  {f.optional && <span className="ml-2 font-normal normal-case tracking-normal text-ink/45">optional</span>}
                </span>
                <input
                  name={`${f.key}-${i}`}
                  className="field"
                  value={kid[f.key]}
                  maxLength={LIMITS[f.key]}
                  inputMode={f.key === "age" ? "numeric" : undefined}
                  autoComplete="off"
                  placeholder={`e.g. ${f.examples[i % f.examples.length]}`}
                  required={!f.optional}
                  onChange={(e) => update(i, f.key, e.target.value)}
                />
                {f.hint && <span className="mt-1.5 block text-[15px] italic leading-snug text-ink/60">{f.hint}</span>}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <button
        type="submit"
        disabled={busy}
        className="mt-10 w-full rounded-sm bg-berry px-6 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.14em] text-snow shadow-[5px_5px_0_var(--color-ink)] transition hover:bg-berry-deep disabled:opacity-60"
      >
        {busy ? "The elves are on it..." : kids.length > 1 ? "Make their Santa videos" : `Make ${kids[0].name}'s Santa video`}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-[15px] text-berry">
          {error}
        </p>
      )}
    </form>
  );
}

export default function OrderDelivery({ id, kids: initial, tips }: { id: string; kids: Kid[]; tips?: ReactNode }) {
  const [kids, setKids] = useState(initial);
  const [done, setDone] = useState(() => initial.length > 0 && initial.every(hasDetails));
  const [saved, setSaved] = useState(true);

  if (!done && kids.length) {
    return (
      <DetailsForm
        id={id}
        kids={kids}
        onDone={(k, ok) => {
          setKids(k);
          setSaved(ok);
          setDone(true);
          requestAnimationFrame(() => window.scrollTo({ top: 0 }));
        }}
      />
    );
  }

  const href = `/api/pdf?id=${encodeURIComponent(id)}`;
  return (
    <div>
      <div className="label text-berry">Special delivery</div>
      <h1 className="mt-3 font-display text-5xl leading-tight">Santa&apos;s video for {listNames(kids.map((k) => k.name))} is ready.</h1>
      <p className="mt-5 text-lg text-ink/70">Bookmark this page. Your links keep working, so you can watch, download and print again anytime.</p>

      <OrderVideos kids={kids} />

      <div className="label mt-14 text-pine-2">The printables</div>
      {saved ? (
        <>
          <p className="mt-2 text-lg text-ink/70">Letter, Nice List certificate, envelope and the Nice List page, in one PDF.</p>
          <div className="mt-5 flex flex-wrap gap-4">
            <a href={href} className="rounded-sm bg-berry px-7 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.14em] text-snow shadow-[5px_5px_0_var(--color-ink)] transition hover:-translate-y-0.5">
              Download the PDF
            </a>
            <a href={`${href}&view=1`} target="_blank" className="self-center font-mono text-sm font-bold uppercase tracking-[0.14em] underline underline-offset-[6px]">
              Open in browser
            </a>
          </div>
        </>
      ) : (
        <p className="mt-2 text-lg text-berry">
          The elves couldn&apos;t file these details with your order, so the PDF isn&apos;t ready yet. Download the video now, then reply to your receipt email and we&apos;ll send the printables.
        </p>
      )}
      {tips}
    </div>
  );
}
