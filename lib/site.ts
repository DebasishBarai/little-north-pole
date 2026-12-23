// Stand-in photo for the sample child (Emma): an AI-generated, made-up child, not a real person.
export const SAMPLE_PHOTO = "/sample/emma-photo.jpg";

// The free preview before payment shows the real video and every printable page with "PREVIEW" repeated
// across them. Set to false to show them unmarked. Paid downloads never have it.
export const PREVIEW_MARK = true;

export const SITE = {
  name: "Little North Pole",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://littlenorthpole.com").replace(/\/$/, ""),
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "hello@littlenorthpole.com",
  owner: "Debasish Barai",
  location: "West Bengal, India",
  updated: "December 17, 2026",
};
