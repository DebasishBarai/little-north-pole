"use client";
import { useEffect, useRef, useState } from "react";

// Light first screen: the WebP poster (3D Santa waving, about 21 KB) paints right away and is the LCP image.
// The 11 second muted 3D sample clip (about 265 KB, with the sample photo on the Nice List and elf report) only starts downloading after the page has loaded,
// and never on Save-Data, 2G or reduced-motion, where the poster stays.
const POSTER = "/sample/santa-poster.webp";
const CLIP = "/video/3d/hero.mp4"; // downloaded at build time by scripts/fetch-clips.mjs

type Conn = { saveData?: boolean; effectiveType?: string };

export default function HeroClip() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const conn = (navigator as Navigator & { connection?: Conn }).connection;
    if (conn?.saveData || /2g$/.test(conn?.effectiveType ?? "") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let io: IntersectionObserver | undefined;
    const start = () => {
      v.muted = true;
      v.src = CLIP;
      v.play().catch(() => {});
      // pause while scrolled away, to save battery on phones
      io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()));
      io.observe(v);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      io?.disconnect();
    };
  }, []);

  return (
    <div className="relative aspect-video overflow-hidden rounded-[4px] bg-pine-2">
      <img
        src={POSTER}
        alt="Santa waving in Emma's personal video: See you on Christmas Eve, Emma! Ho ho ho!"
        width={640}
        height={360}
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <video
        ref={ref}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden
        onPlaying={() => setPlaying(true)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${playing ? "opacity-100" : "opacity-0"}`}
      />
      <span className="absolute left-2 top-2 rounded-full bg-black/45 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-snow backdrop-blur-sm">
        Sample · Emma&apos;s video
      </span>
    </div>
  );
}
