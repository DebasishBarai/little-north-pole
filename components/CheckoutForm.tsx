"use client";
import { loadStripe } from "@stripe/stripe-js/pure";
import type { Appearance, Stripe, StripeElements } from "@stripe/stripe-js";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  cancelPayment,
  CheckoutError,
  clearSession,
  confirmCheckout,
  getCheckout,
  isPaid,
  loadSession,
  money,
  updateCheckout,
  type Address,
  type AddressField,
  type CheckoutSession,
  type Details,
  type FieldErrors,
  type PublicCheckout,
} from "@/lib/checkout";
import { countryOptions, isCountry, STATES } from "@/lib/countries";
import { loadDraft } from "@/lib/draft";
import { EMAIL_RE } from "@/lib/letter";
import { SITE } from "@/lib/site";

const BACK = "/?preview=1#write";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Stripe's card form, dressed like the fields around it.
const APPEARANCE: Appearance = {
  theme: "stripe",
  variables: { colorPrimary: "#a8232b", colorText: "#1e2b4a", colorDanger: "#a8232b", colorBackground: "#ffffff", borderRadius: "4px", fontSizeBase: "16px", spacingUnit: "4px" },
  rules: {
    ".Input": { border: "1.5px solid rgba(30,43,74,.28)", boxShadow: "none", padding: "12px" },
    ".Input:focus": { border: "1.5px solid #a8232b", boxShadow: "none" },
    ".Label": { fontWeight: "600", fontSize: "15px" },
    ".Tab": { border: "1.5px solid rgba(30,43,74,.28)", boxShadow: "none" },
    ".Tab--selected": { border: "1.5px solid #a8232b", boxShadow: "none" },
  },
};

const INPUT = "mt-1.5 block w-full rounded border-[1.5px] bg-white px-3 py-3 font-sans text-[16px] text-ink outline-none transition focus:border-berry";
const inputClass = (bad?: string) => `${INPUT} ${bad ? "border-berry" : "border-ink/30"}`;

function Field({ id, label, error, hint, className = "", children }: { id: string; label: string; error?: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-[15px] font-semibold">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-[14px] leading-snug text-ink/60">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[14px] text-berry">
          {error}
        </p>
      )}
    </div>
  );
}

function Notice({ label, title, children, href, action }: { label: string; title: string; children: ReactNode; href: string; action: string }) {
  return (
    <div className="py-10">
      <div className="label text-berry">{label}</div>
      <h1 className="mt-3 font-display text-4xl leading-tight">{title}</h1>
      <p className="mt-4 text-lg text-ink/70">{children}</p>
      <a href={href} className="mt-8 inline-block rounded-sm bg-berry px-6 py-4 font-mono text-[15px] font-bold uppercase tracking-[0.12em] text-snow hover:bg-berry-deep">
        {action}
      </a>
    </div>
  );
}

type Values = { email: string; name: string; country: string; line1: string; city: string; state: string; postal_code: string };
const EMPTY: Values = { email: "", name: "", country: "", line1: "", city: "", state: "", postal_code: "" };
// Top to bottom, so the first problem on the page gets the focus.
const ORDER: (keyof Values)[] = ["email", "name", "country", "line1", "postal_code", "city", "state"];
const WALLETS = ["apple_pay", "google_pay"];

// Our own checkout page. The money side is still Polar's: it holds the checkout, works out the tax,
// charges the card and sends the receipt (see lib/checkout.ts). If anything here can't load, the buyer
// is offered Polar's own page for the same checkout, so a sale is never stuck.
export default function CheckoutForm() {
  const [phase, setPhase] = useState<"loading" | "form" | "missing" | "closed" | "unavailable" | "paid">("loading");
  const [session, setSession] = useState<CheckoutSession | null>(null);
  const [checkout, setCheckout] = useState<PublicCheckout | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [cardReady, setCardReady] = useState(false);
  const [cardFailed, setCardFailed] = useState(false);
  const [method, setMethod] = useState("card");
  const [countries, setCountries] = useState<ReturnType<typeof countryOptions> | null>(null);

  const cardRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const stripeRef = useRef<Stripe | null>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  // Saves to Polar run one after another, so a slow answer for the old country can't overwrite the new one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const finish = useCallback((c: PublicCheckout) => {
    setPhase("paid");
    clearSession();
    window.location.replace(`/thank-you?checkout_id=${encodeURIComponent(c.id)}`);
  }, []);

  const save = useCallback((s: CheckoutSession, d: Details) => {
    const next = queue.current.catch(() => {}).then(() => updateCheckout(s, d));
    queue.current = next;
    return next;
  }, []);

  // Open the checkout made when they tapped the pay button on the preview.
  useEffect(() => {
    let live = true;
    const s = loadSession();
    if (!s) {
      setPhase("missing");
      return;
    }
    setSession(s);
    setCountries(countryOptions());
    setNames((loadDraft()?.kids ?? []).map((k) => k.name.trim()).filter(Boolean));
    (async () => {
      try {
        let c = await getCheckout(s);
        if (!live) return;
        if (isPaid(c)) return finish(c);
        if (c.status !== "open") return setPhase("closed");
        // Start with a country chosen, so nobody has to find theirs in a list of 240: the one saved on the
        // checkout, else the one they are visiting from.
        const saved = c.customer_billing_address;
        const country = isCountry(saved?.country) ? saved.country : isCountry(s.country) ? s.country : "US";
        if (saved?.country !== country) c = await save(s, { customer_billing_address: { country } });
        if (!live) return;
        setCheckout(c);
        setValues({
          email: c.customer_email ?? "",
          name: c.customer_name ?? "",
          country,
          line1: saved?.line1 ?? "",
          city: saved?.city ?? "",
          state: saved?.state ?? "",
          postal_code: saved?.postal_code ?? "",
        });
        setPhase("form");
      } catch (e) {
        if (live) setPhase(e instanceof CheckoutError && e.kind === "closed" ? "closed" : "unavailable");
      }
    })();
    return () => {
      live = false;
    };
  }, [finish, save]);

  // Stripe's secure card form.
  const key = checkout?.payment_processor_metadata.publishable_key;
  const first = useRef<PublicCheckout | null>(null);
  if (!first.current && checkout) first.current = checkout;
  useEffect(() => {
    const c = first.current;
    if (phase !== "form" || !key || !c || !cardRef.current) return;
    let live = true;
    let elements: StripeElements | null = null;
    const box = cardRef.current;
    const failed = () => live && setCardFailed(true);
    // An ad blocker or a bad connection can leave Stripe loading forever.
    const slow = setTimeout(failed, 20000);
    loadStripe(key)
      .then((stripe) => {
        if (!live) return;
        if (!stripe) return failed();
        elements = stripe.elements({
          mode: "payment",
          amount: c.total_amount,
          currency: c.currency,
          paymentMethodCreation: "manual",
          allowedPaymentMethodTypes: c.payment_method_types,
          appearance: APPEARANCE,
        });
        const never = "never" as const;
        const payment = elements.create("payment", {
          layout: "tabs",
          paymentMethodOrder: ["apple_pay", "google_pay", "card"],
          // We ask for these ourselves, below the card.
          fields: { billingDetails: { name: never, email: never, phone: never, address: never } },
          terms: { card: never, applePay: never, googlePay: never },
        });
        payment.on("ready", () => {
          clearTimeout(slow);
          if (!live) return;
          setCardFailed(false);
          setCardReady(true);
        });
        payment.on("loaderror", failed);
        payment.on("change", (e) => live && setMethod(e.value.type));
        payment.mount(box);
        stripeRef.current = stripe;
        elementsRef.current = elements;
      })
      .catch(failed);
    return () => {
      live = false;
      clearTimeout(slow);
      elements?.getElement("payment")?.destroy();
      stripeRef.current = null;
      elementsRef.current = null;
      setCardReady(false);
    };
  }, [phase, key]);

  // The total and the ways to pay can change with the country.
  const total = checkout?.total_amount;
  const methods = checkout?.payment_method_types?.join();
  useEffect(() => {
    if (!cardReady || !total) return;
    elementsRef.current?.update({ amount: total, ...(methods ? { allowedPaymentMethodTypes: methods.split(",") } : {}) });
  }, [cardReady, total, methods]);

  const needs = (f: AddressField) => checkout?.billing_address_fields[f] === "required";
  const wallet = WALLETS.includes(method);

  function fail(message: string, fields: FieldErrors = {}) {
    setErrors(fields);
    setError(message);
    setBusy("");
    const firstBad = ORDER.find((k) => fields[k]);
    requestAnimationFrame(() => {
      const el = firstBad ? document.getElementById(`co-${firstBad}`) : errorRef.current;
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      if (firstBad) el?.focus({ preventScroll: true });
    });
  }

  const set = (k: keyof Values, v: string) => {
    setValues((o) => ({ ...o, [k]: v }));
    setErrors((o) => ({ ...o, [k]: undefined }));
    setError("");
  };

  function changeCountry(country: string) {
    if (!session) return;
    set("country", country);
    setValues((o) => ({ ...o, country, state: "" }));
    setErrors({});
    save(session, { customer_billing_address: { country } })
      .then(setCheckout)
      .catch(() => fail("We couldn't update the country. Please choose it again."));
  }

  function check(): FieldErrors {
    const bad: FieldErrors = {};
    if (!EMAIL_RE.test(values.email.trim())) bad.email = values.email.trim() ? "That email doesn't look right. Please check it." : "Please enter your email. Your receipt goes there.";
    if (!wallet && !values.name.trim()) bad.name = "Please enter the name on the card.";
    if (!values.country) bad.country = "Please choose your country.";
    if (needs("line1") && !values.line1.trim()) bad.line1 = "Please enter your street address.";
    if (needs("postal_code") && !values.postal_code.trim()) bad.postal_code = values.country === "US" ? "Please enter your ZIP code." : "Please enter your postal code.";
    else if (needs("postal_code") && values.country === "US" && !/^\d{5}(-?\d{4})?$/.test(values.postal_code.trim())) bad.postal_code = "A US ZIP code has 5 digits.";
    if (needs("city") && !values.city.trim()) bad.city = "Please enter your city.";
    if (needs("state") && !values.state) bad.state = "Please choose your state.";
    return bad;
  }

  function details(): Details {
    const address: Address = { country: values.country };
    for (const f of ["line1", "city", "state", "postal_code"] as const) if (needs(f)) address[f] = values[f].trim();
    return { customer_email: values.email.trim(), ...(values.name.trim() ? { customer_name: values.name.trim() } : {}), customer_billing_address: address };
  }

  // After an attempt whose outcome we don't know, ask Polar before saying anything about money.
  async function settle(s: CheckoutSession, message: string) {
    setBusy("Checking your payment...");
    for (let i = 0; i < 5; i++) {
      await wait(i ? 2500 : 1000);
      try {
        const c = await getCheckout(s);
        if (isPaid(c)) return finish(c);
        if (c.status !== "open") return setPhase("closed");
        if (i >= 2) return fail(message);
      } catch (e) {
        if (e instanceof CheckoutError && e.kind === "closed") return setPhase("closed");
      }
    }
    fail(`We can't tell yet whether your payment went through. Before trying again, please check your email for a receipt, or write to ${SITE.email}.`);
  }

  async function pay(e: FormEvent) {
    e.preventDefault();
    const stripe = stripeRef.current;
    const elements = elementsRef.current;
    if (busy || !session || !checkout || !stripe || !elements) return;
    setError("");
    setErrors({});
    const bad = check();
    if (Object.keys(bad).length) return fail("", bad);

    setBusy("Checking your details...");
    // First, straight from the tap: Apple Pay and Google Pay refuse to open after a wait.
    const { error: cardError } = await elements.submit();
    if (cardError) {
      // A missing or mistyped card number is already marked in the card form itself.
      if (cardError.type === "validation_error") {
        setBusy("");
        cardRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      return fail(cardError.message ?? "Please check your card details.");
    }

    const d = details();
    let confirming = false;
    try {
      const c = await save(session, d);
      setCheckout(c);
      if (isPaid(c)) return finish(c);
      // Never charge more than the amount on the button they tapped.
      if (c.total_amount !== checkout.total_amount) {
        return fail(`With tax for your address, the total is now ${money(c.total_amount, c.currency)}. Tap the button again if that's OK.`);
      }

      const a = d.customer_billing_address;
      const { confirmationToken, error: tokenError } = await stripe.createConfirmationToken({
        elements,
        params: {
          payment_method_data: {
            billing_details: {
              name: d.customer_name ?? null,
              email: d.customer_email ?? null,
              phone: null,
              address: { country: a?.country ?? null, line1: a?.line1 ?? null, line2: null, city: a?.city ?? null, state: a?.state ?? null, postal_code: a?.postal_code ?? null },
            },
          },
        },
      });
      if (tokenError || !confirmationToken) return fail(tokenError?.message ?? "Please check your card details.");

      setBusy("Paying...");
      confirming = true;
      const paid = await confirmCheckout(session, { ...d, confirmation_token_id: confirmationToken.id, payment_method_type: confirmationToken.payment_method_preview.type });

      // Some banks ask the buyer to approve the payment.
      const { intent_status, intent_client_secret } = paid.payment_processor_metadata;
      if (intent_status === "requires_action" && intent_client_secret) {
        setBusy("Waiting for your bank...");
        const { error: actionError, paymentIntent } = await stripe.handleNextAction({ clientSecret: intent_client_secret });
        if (actionError) return fail(actionError.message ?? "Your bank didn't approve the payment. Please try another card.");
        if (paymentIntent?.status === "requires_action") {
          await cancelPayment(session).catch(() => {});
          return fail("The payment wasn't finished, so you have not been charged. Please try again.");
        }
      }
      finish(paid);
    } catch (e) {
      if (!(e instanceof CheckoutError)) return confirming ? settle(session, "The payment didn't go through. Please try again.") : fail("Something went wrong. Please try again.");
      if (e.kind === "closed") return setPhase("closed");
      if (e.kind === "busy" || (confirming && e.kind === "network")) return settle(session, "The payment didn't go through. Please try again.");
      fail(e.message, e.fields);
    }
  }

  if (phase === "missing" || phase === "closed") {
    const closed = phase === "closed";
    return (
      <Notice label={closed ? "This checkout has closed" : "Nothing to pay for yet"} title={closed ? "Let's start a fresh one." : "Make the video first."} href={closed ? BACK : "/#write"} action={closed ? "Back to the video" : "Make my child's video"}>
        {closed ? "Checkouts close after a day, or once they're paid. Your video and details are still here. If you already paid, your order link is in your receipt email." : "Type your child's first name, watch their video, then come back here to download it."}
      </Notice>
    );
  }
  if (phase === "unavailable") {
    return (
      <Notice label="A snowdrift on the line" title="We couldn't open the payment form." href={session?.url ?? BACK} action="Pay on Polar's page instead">
        Polar is the payment company we use. Their own page opens the same order, and you come straight back here to download.
      </Notice>
    );
  }
  if (phase === "loading" || phase === "paid" || !checkout || !session) {
    return (
      <div className="py-20 text-center" role="status">
        <p className="font-display text-3xl">{phase === "paid" ? "Thank you! Opening your video..." : "Opening secure payment..."}</p>
      </div>
    );
  }

  const family = names.length > 1;
  const amount = money(checkout.total_amount, checkout.currency);
  // Prices are set to include tax (see createCheckout), but say what Polar says, not what we expect.
  const taxKind = checkout.tax_behavior ?? checkout.product_price?.tax_behavior;
  const taxNote =
    taxKind === "inclusive" ? "tax included" : checkout.tax_amount ? `with ${money(checkout.tax_amount, checkout.currency)} tax` : checkout.tax_amount === 0 ? "no tax added" : "plus tax, if any";
  const who = names.length ? (family ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]) : "your child";
  const states = STATES[values.country];
  const text = (k: keyof Values) => ({
    id: `co-${k}`,
    value: values[k],
    "aria-invalid": Boolean(errors[k]),
    "aria-describedby": errors[k] ? `co-${k}-error` : undefined,
    onChange: (e: { target: { value: string } }) => set(k, e.target.value),
  });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px] lg:gap-14">
      <div>
        <a href={BACK} className="font-mono text-sm font-bold text-ink/60 underline underline-offset-4 hover:text-ink">
          ← Back to the video
        </a>
        <div className="mt-5 flex items-center gap-4">
          {/* On a wide screen the picture is in the order card instead. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/video/3d/scene2.jpg" alt="" width={960} height={540} className="h-[76px] w-[76px] shrink-0 rounded-full border-2 border-ink object-cover object-[12%_50%] lg:hidden" />
          <h1 className="font-display text-[30px] leading-tight sm:text-4xl">
            Get {who === "your child" ? "your child's" : `${who}'s`} Santa {family ? "videos" : "video"}
          </h1>
        </div>
      </div>

      <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="overflow-hidden rounded-sm border-2 border-ink bg-snow shadow-[6px_6px_0_var(--color-ink)] lg:sticky lg:top-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/video/3d/scene2.jpg" alt="Santa in his armchair by the fire, from the video" width={960} height={540} className="hidden aspect-video w-full object-cover lg:block" />
          <div className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="label text-berry">{family ? `Sibling pack · ${names.length} children` : "Single pack"}</div>
                <p className="mt-1.5 text-[16px] leading-snug text-ink/75">
                  {family ? "Their Santa videos" : "The Santa video"} (MP4), plus the letter, certificate, envelope and Nice List page to print.
                </p>
              </div>
              <div className="text-right">
                <div className="font-display text-3xl leading-none">{amount}</div>
                <div className="mt-1.5 whitespace-nowrap text-[13px] text-ink/60">{taxNote}</div>
              </div>
            </div>
            <ul className="mt-4 space-y-1 border-t border-ink/15 pt-4 text-[15px] text-ink/75">
              <li>✓ Download right after you pay. Nothing is mailed.</li>
              <li>✓ Not happy with it? Full refund within 14 days.</li>
              <li>✓ One payment. No account, no subscription.</li>
            </ul>
          </div>
        </div>
      </aside>

      <form noValidate onSubmit={pay} className="grid gap-6">
        <Field id="co-email" label="Email" error={errors.email} hint="Your receipt goes here.">
          <input {...text("email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={254} className={inputClass(errors.email)} />
        </Field>

        <div>
          <div ref={cardRef} className={cardReady ? "" : "min-h-[210px]"} />
          {!cardReady && !cardFailed && (
            <p role="status" className="-mt-[210px] h-[210px] animate-pulse rounded bg-ink/5 pt-20 text-center text-[15px] text-ink/60">
              Loading the secure card form...
            </p>
          )}
          {cardFailed && !cardReady && (
            <p role="alert" className="-mt-[210px] text-[16px] text-berry">
              The card form didn&apos;t load. Please{" "}
              <a href={session.url} className="font-semibold underline underline-offset-2">
                pay on Polar&apos;s page instead
              </a>
              . It&apos;s the same order.
            </p>
          )}
        </div>

        {!wallet && (
          <Field id="co-name" label="Name on card" error={errors.name}>
            <input {...text("name")} type="text" autoComplete="cc-name" maxLength={120} className={inputClass(errors.name)} />
          </Field>
        )}

        <fieldset className="grid grid-cols-2 gap-x-4 gap-y-6">
          <legend className="sr-only">Billing address</legend>
          <Field id="co-country" label="Country" error={errors.country} className="col-span-2">
            <select {...text("country")} onChange={(e) => changeCountry(e.target.value)} autoComplete="billing country" className={inputClass(errors.country)}>
              {countries?.first.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
              <option disabled>──────────</option>
              {countries?.rest.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          {needs("line1") && (
            <Field id="co-line1" label="Billing street address" error={errors.line1} hint="For sales tax and your bank's card check. Nothing is mailed." className="col-span-2">
              <input {...text("line1")} type="text" autoComplete="billing address-line1" maxLength={200} className={inputClass(errors.line1)} />
            </Field>
          )}
          {needs("postal_code") && (
            <Field id="co-postal_code" label={values.country === "US" ? "ZIP code" : "Postal code"} error={errors.postal_code} hint={needs("line1") ? undefined : "Only for sales tax."}>
              <input {...text("postal_code")} type="text" inputMode={values.country === "US" ? "numeric" : "text"} autoComplete="billing postal-code" maxLength={12} className={inputClass(errors.postal_code)} />
            </Field>
          )}
          {needs("city") && (
            <Field id="co-city" label="City" error={errors.city} className={needs("postal_code") ? "" : "col-span-2"}>
              <input {...text("city")} type="text" autoComplete="billing address-level2" maxLength={100} className={inputClass(errors.city)} />
            </Field>
          )}
          {needs("state") && (
            <Field id="co-state" label={values.country === "CA" ? "Province" : "State"} error={errors.state} className={needs("postal_code") && !needs("city") ? "" : "col-span-2"}>
              {states ? (
                <select {...text("state")} autoComplete="billing address-level1" className={inputClass(errors.state)}>
                  <option value="" disabled>
                    Choose...
                  </option>
                  {states.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input {...text("state")} type="text" autoComplete="billing address-level1" maxLength={100} className={inputClass(errors.state)} />
              )}
            </Field>
          )}
        </fieldset>

        <div>
          {error && (
            <p ref={errorRef} role="alert" className="mb-4 rounded border-[1.5px] border-berry bg-berry/5 px-4 py-3 text-[16px] text-berry">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={Boolean(busy) || !cardReady}
            className="w-full rounded-sm bg-berry px-6 py-[18px] font-mono text-[16px] font-bold uppercase tracking-[0.1em] text-snow shadow-[5px_5px_0_var(--color-ink)] transition hover:bg-berry-deep disabled:opacity-60"
          >
            {busy || `Pay ${amount}`}
          </button>
          <p className="mt-5 text-center text-[13px] leading-relaxed text-ink/60">
            By tapping Pay, you authorize Polar Software, Inc., our online reseller and merchant of record, to charge your selected payment method the amount shown above, and agree to the{" "}
            <a href="https://polar.sh/legal/checkout-buyer-terms" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              Buyer Terms
            </a>
            . This is a one-time charge. Card details go straight to Stripe, Polar&apos;s card processor. We never see them.
          </p>
          <p className="mt-3 text-center text-[14px] text-ink/60">
            Trouble paying?{" "}
            <a href={session.url} className="underline underline-offset-2 hover:text-ink">
              Use Polar&apos;s payment page
            </a>{" "}
            or write to{" "}
            <a href={`mailto:${SITE.email}`} className="underline underline-offset-2 hover:text-ink">
              {SITE.email}
            </a>
            .
          </p>
        </div>
      </form>
    </div>
  );
}
