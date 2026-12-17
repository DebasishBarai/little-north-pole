# Little North Pole

A personalized animated Santa video (rendered in the browser, MP4 download) plus printable letter, Nice List certificate, envelope and Nice List page.

- Next.js 16 + Tailwind 4, deployed on Vercel
- Polar checkout. Before payment only the child's first name(s) and the parent's email are asked for; the names go in the checkout metadata. The rest (age, good deed, wish, goal, pet, hometown) is asked for on the thank-you page after payment and saved in the Polar customer's metadata, one key per child per checkout (`lnp_<checkout id>_<n>`), because a paid checkout or order can't take new metadata. No database.
- Optional child photo (one per child), added on the thank-you page. It is cropped to a 640 px JPEG in the browser, kept only in that browser's IndexedDB (cleared after 60 days), drawn into the video in the browser, and sent only in the body of `POST /api/pdf`, which embeds it in memory and stores nothing. No file storage.
- PDFs are generated on demand with pdf-lib. The video is drawn on a canvas and encoded in the browser (WebCodecs + mp4-muxer, MediaRecorder fallback). No paid APIs.

## Setup

1. In Polar, create two one-time products: **Single pack** ($14) and **Sibling pack** ($19).
2. Set env vars (see `.env.example`): `POLAR_ACCESS_TOKEN` (scopes: checkouts:read, checkouts:write, orders:read, customers:read, customers:write), `POLAR_ENV`, `POLAR_PRODUCT_SINGLE`, `POLAR_PRODUCT_FAMILY`.
3. `npm install && npm run dev`

## Routes

- `/` landing page, form and live preview
- `POST /api/checkout` creates a Polar checkout session
- `/thank-you?checkout_id=...` asks for the remaining details, then shows the video and downloads (also lets buyers look up an order)
- `POST /api/details` saves the post-payment details for a paid order
- `/api/pdf?id=...` paid PDF, `POST /api/pdf` the same with photos (`{ id, photos, view }`), `/api/pdf?sample=1` watermarked sample

## Meta Pixel funnel

`PageView` → `ViewContent` (order form scrolls into view) → `FormStart` (custom, first focus of a name field) → `InitiateCheckout` (just before the checkout redirect) → `Purchase` (thank-you page, once per order). ViewContent and FormStart fire at most once per page load.
