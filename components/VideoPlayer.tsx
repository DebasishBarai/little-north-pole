"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Kid } from "@/lib/letter";
import { draw, DURATION, H, W, loadVideoFonts } from "@/lib/video/scene";
import { startSoundtrack } from "@/lib/video/audio";
import { pauseClips, seekClipsTo, syncClips } from "@/lib/video/clips";

type Props = { kid: Kid; photo?: ImageBitmap | null; watermark?: boolean; allowDownload?: boolean; posterAt?: number; className?: string };

export default function VideoPlayer({ kid, photo = null, watermark = false, allowDownload = false, posterAt = 4.2, className = "" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const kidRef = useRef(kid);
  const photoRef = useRef(photo);
  const acRef = useRef<AudioContext | null>(null);
  const soundRef = useRef<ReturnType<typeof startSoundtrack> | null>(null);
  const rafRef = useRef(0);
  const [state, setState] = useState<"idle" | "playing" | "ended">("idle");
  const [time, setTime] = useState(0);
  const [exporting, setExporting] = useState<{ p: number; label: string } | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  // Bumped to swap in a fresh canvas when the page comes back from the browser's back/forward cache.
  const [canvasKey, setCanvasKey] = useState(0);
  kidRef.current = kid;
  photoRef.current = photo;

  const paint = useCallback(
    (t: number) => {
      const ctx = canvasRef.current?.getContext("2d");
      if (ctx) draw(ctx, t, kidRef.current, { watermark, photo: photoRef.current });
    },
    [watermark]
  );

  useEffect(() => {
    loadVideoFonts().then(() => setFontsReady(true));
  }, []);

  // poster frame (and live updates while paused)
  useEffect(() => {
    if (state === "playing") return;
    const t = state === "ended" ? DURATION - 1.3 : posterAt;
    paint(t);
    // once the 3D clip for that moment has the right frame, draw it again with the clip
    let live = true;
    seekClipsTo(t, 8000).then(() => live && paint(t));
    return () => {
      live = false;
    };
  }, [kid, photo, paint, posterAt, state, fontsReady, canvasKey]);

  // debug hook for screenshots: window.dispatchEvent(new CustomEvent("np-seek", { detail: 12 }))
  useEffect(() => {
    const h = (e: Event) => {
      const t = Number((e as CustomEvent).detail) || 0;
      seekClipsTo(t).then(() => paint(t));
    };
    window.addEventListener("np-seek", h);
    return () => window.removeEventListener("np-seek", h);
  }, [paint]);

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    pauseClips();
    soundRef.current?.stop();
    soundRef.current = null;
    acRef.current?.close().catch(() => {});
    acRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  // Leaving for checkout and coming back with the back button restores the page from the
  // back/forward cache, and mobile Chrome throws away what was drawn on the canvas in the meantime,
  // which left a blank dark box. Stop playback on the way out; on the way back swap in a fresh
  // canvas, which the poster effect above draws again. Also redraw if the browser restores a lost
  // canvas context, or the tab comes back into view.
  useEffect(() => {
    const onHide = () => {
      stop();
      setState("idle");
      setTime(0);
    };
    const onShow = (e: PageTransitionEvent) => e.persisted && setCanvasKey((k) => k + 1);
    const onVisible = () => document.visibilityState === "visible" && setCanvasKey((k) => k + 1);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisible);
    const canvas = canvasRef.current;
    const onRestored = () => setCanvasKey((k) => k + 1);
    canvas?.addEventListener("contextrestored", onRestored);
    return () => {
      canvas?.removeEventListener("contextrestored", onRestored);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [stop, canvasKey]);

  async function play() {
    stop();
    // Created and resumed right inside the tap, before anything is awaited: mobile browsers and in-app
    // browsers only let sound start from a user gesture. "playback" asks for a larger buffer, which
    // phones need to avoid dropouts.
    let ac: AudioContext;
    try {
      ac = new AudioContext({ latencyHint: "playback" });
    } catch {
      ac = new AudioContext();
    }
    acRef.current = ac;
    const resumed = ac.resume().catch(() => {});
    await Promise.all([loadVideoFonts(), resumed]);
    if (acRef.current !== ac) return;
    const start = ac.currentTime + 0.15;
    const sound = startSoundtrack(ac, ac.destination, start, 0);
    soundRef.current = sound;
    // The picture follows what is heard, which reaches the speaker this much after ac.currentTime.
    const latency = Math.min(0.5, (ac.outputLatency || 0) + (ac.baseLatency || 0));
    setState("playing");
    const tick = () => {
      if (acRef.current !== ac) return;
      sound.pump();
      const t = ac.currentTime - start - latency;
      if (t >= DURATION) {
        stop();
        setState("ended");
        setTime(DURATION);
        return;
      }
      syncClips(Math.max(0, t));
      paint(Math.max(0, t));
      setTime(t);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function pauseToStart() {
    stop();
    setState("idle");
    setTime(0);
  }

  async function download() {
    if (exporting) return;
    stop();
    setState("idle");
    setExporting({ p: 0, label: "Warming up the sleigh..." });
    try {
      // The encoder (mp4-muxer) is only needed here, so it loads on demand.
      const { exportVideo } = await import("@/lib/video/export");
      const { blob, ext } = await exportVideo(kidRef.current, (p, label) => setExporting({ p, label: label ?? "" }), photoRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Santa-video-${(kidRef.current.name || "for-you").replace(/[^A-Za-z0-9]/g, "")}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      console.error(e);
      alert("Sorry, this browser couldn't make the video file. Try Chrome or Safari on a computer.");
    } finally {
      setExporting(null);
    }
  }

  const pct = Math.min(100, (time / DURATION) * 100);

  return (
    <div className={className}>
      <div className="group relative overflow-hidden rounded-md bg-[#081826] shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)] ring-1 ring-black/10">
        <canvas
          key={canvasKey}
          ref={canvasRef}
          width={W}
          height={H}
          className="block aspect-video w-full"
        />
        {state !== "playing" && (
          <button
            type="button"
            onClick={play}
            aria-label={state === "ended" ? "Watch again" : "Play Santa's video"}
            className="absolute inset-0 flex items-end justify-start p-[3%] transition hover:bg-white/5"
          >
            <span className="flex items-center gap-2.5 rounded-full bg-berry px-5 py-3 font-mono text-xs font-bold uppercase tracking-[0.14em] text-snow shadow-[4px_4px_0_rgba(0,0,0,.35)] transition group-hover:scale-105 sm:text-sm">
              <svg viewBox="0 0 20 20" className="h-4 w-4 fill-current" aria-hidden>
                <path d="M5 3.5v13l11-6.5z" />
              </svg>
              {state === "ended" ? "Watch again" : "Play with sound"}
            </span>
          </button>
        )}
        {state === "playing" && (
          <button type="button" onClick={pauseToStart} className="absolute inset-0" aria-label="Stop video" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
          <div className="h-full bg-gold-light" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {allowDownload && (
        <div className="mt-4">
          {exporting ? (
            <div className="rounded-sm border-2 border-ink bg-snow p-3">
              <div className="flex justify-between font-mono text-xs font-bold uppercase tracking-[0.12em]">
                <span>{exporting.label}</span>
                <span>{Math.round(exporting.p * 100)}%</span>
              </div>
              <div className="mt-2 h-2 bg-ink/10">
                <div className="h-full bg-berry transition-[width]" style={{ width: `${exporting.p * 100}%` }} />
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={download}
              className="rounded-sm bg-ink px-6 py-3.5 font-mono text-sm font-bold uppercase tracking-[0.14em] text-snow shadow-[4px_4px_0_var(--color-berry)] transition hover:-translate-y-0.5"
            >
              Download video (MP4)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
