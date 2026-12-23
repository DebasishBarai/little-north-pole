import { useId } from "react";

// "PREVIEW" repeated diagonally over a printable page in the free preview, so a screenshot isn't the real
// thing. The parent must be positioned. Drawn as one SVG that scales with the page. The paid PDF is made on
// the server (lib/pdf.ts) and never has it.
export default function PreviewMark() {
  const id = `preview-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full select-none" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id={id} width="52" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <g fill="#1e2b4a" fillOpacity="0.17" fontFamily="var(--font-mono)" fontWeight="700" fontSize="8" letterSpacing="1">
            <text x="3" y="11">PREVIEW</text>
            {/* Second row starts half a step over. It runs past the tile's edge, so it is drawn twice. */}
            <text x="-23" y="26">PREVIEW</text>
            <text x="29" y="26">PREVIEW</text>
          </g>
        </pattern>
      </defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
    </svg>
  );
}
