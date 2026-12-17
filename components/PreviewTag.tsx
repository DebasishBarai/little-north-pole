// Small "Preview" tag for the free preview of a printable page. The parent must be positioned and set
// containerType: inline-size, so the tag scales with the page.
export default function PreviewTag() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute select-none rounded-full bg-ink/55 font-mono font-bold text-snow/90"
      style={{ top: "2.4cqw", right: "2.4cqw", fontSize: "max(2.1cqw, 8px)", padding: "0.5cqw 1.6cqw", letterSpacing: "0.12em" }}
    >
      PREVIEW
    </span>
  );
}
