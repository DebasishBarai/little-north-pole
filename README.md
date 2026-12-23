# Little North Pole

A personalized animated Santa video (rendered in the browser, MP4 download) plus printable letter, Nice List certificate, envelope and Nice List page.

- Next.js 16 + Tailwind 4, deployed on Vercel
- Preview first, pay to download. The form on the home page asks for everything (name, good deed, wish, and optionally age, pet, goal, hometown, photo). The visitor then sees their whole video and every printable page (HTML renders of the PDF pages) for free. `PREVIEW_MARK` in `lib/site.ts` repeats a "PREVIEW" watermark across all of them; it is on, and paid downloads never have it. Only the "Pay $14 and download" button opens checkout. All details go in the checkout metadata, one key per field (`k0_name`, `k0_deed`, ...), plus a `draft` id. No database.
- Our own checkout page (`/checkout`, `components/CheckoutForm.tsx`, `lib/checkout.ts`). `POST /api/checkout` creates the Polar checkout and returns its client secret, which stays in that tab's `sessionStorage`. The page saves the buyer's details and confirms the payment through Polar's public client endpoints, with the card typed into Stripe's own form (Polar's Stripe account; its key comes with the checkout). Polar is still the merchant of record and sends the receipt. If the card form can't load, the buyer is sent to Polar's hosted page for the same order. Prices are sent as tax-inclusive, so $14 is the whole price; amounts come from `PRICE` in `lib/pixel.ts`, not the Polar catalog.
- Apple Pay and Google Pay show on our page only after the domain is verified in Polar (Settings → Domains) and added under Settings → Embedding.
- Paid downloads: the clean MP4 export and the PDF live only on `/thank-you`, which loads the checkout from Polar server-side and shows them only when it has succeeded. `/api/pdf` checks the same before building the PDF. Orders placed Dec 16 to 17, 2026 carried only names; for those the thank-you page still asks for the rest and saves it in the Polar customer metadata (`lnp_<checkout id>_<n>`).
- The order in progress is kept in the browser (`localStorage`, `lib/draft.ts`) so it survives a reload or the trip to checkout and back (`return_url` is `/?preview=1#write`, which reopens the preview).
- Optional child photo (one per child), added on the home page form (or later on the order page). It is cropped to a 640 px JPEG in the browser, kept only in that browser's IndexedDB under the draft id (cleared after 60 days), drawn into the video in the browser, and sent only in the body of `POST /api/pdf`, which embeds it in memory and stores nothing. No file storage. The draft id in the checkout metadata lets the order page find the same photos.
- PDFs are generated on demand with pdf-lib. The video is drawn on a canvas and encoded in the browser (WebCodecs + mp4-muxer, MediaRecorder fallback). No paid APIs.

## Setup

1. In Polar, create two one-time products: **Single pack** ($14) and **Sibling pack** ($19).
2. Set env vars (see `.env.example`): `POLAR_ACCESS_TOKEN` (scopes: checkouts:read, checkouts:write, orders:read, customers:read, customers:write), `POLAR_ENV`, `POLAR_PRODUCT_SINGLE`, `POLAR_PRODUCT_FAMILY`.
3. `npm install && npm run dev`

## Routes

- `/` landing page, form and live preview
- `POST /api/checkout` creates a Polar checkout session
- `/checkout` our payment page for the checkout in progress
- `/thank-you?checkout_id=...` shows the video download and the PDF once Polar confirms payment (asks for missing details on older orders; also lets buyers look up an order)
- `POST /api/details` saves the post-payment details for a paid order
- `/api/pdf?id=...` paid PDF, `POST /api/pdf` the same with photos (`{ id, photos, view }`), `/api/pdf?sample=1` watermarked sample

## Meta Pixel funnel

`PageView` → `ViewContent` (order form scrolls into view) → `FormStart` (custom, first focus of a form field) → `AddToCart` (their preview is made) → `InitiateCheckout` (pay button on the preview, just before the checkout page opens) → `Purchase` (thank-you page, once per order). ViewContent, FormStart and AddToCart fire at most once per page load.
