// Lottie animations inside the Santa video.
// Each animation renders into its own small canvas with lottie-web's canvas renderer, seeked to an
// exact frame, and is then drawn into the video frame. Seeking is synchronous, so the same frame
// comes out every time for a given t: live playback and the MP4 download stay identical.
// The animation files are made by scripts/gen-lottie.mjs and belong to this project.
import type { AnimationItem, LottiePlayer } from "lottie-web";
import burst from "./lottie/burst.json";
import confetti from "./lottie/confetti.json";
import twinkle from "./lottie/twinkle.json";
import snowflake from "./lottie/snowflake.json";
import badge from "./lottie/badge.json";
import dust from "./lottie/dust.json";

const DATA = { burst, confetti, twinkle, snowflake, badge, dust };
export type LottieName = keyof typeof DATA;

type Entry = { anim: AnimationItem; canvas: HTMLCanvasElement; frames: number; fr: number; w: number; h: number; at: number };
const loaded: Partial<Record<LottieName, Entry>> = {};
let loading: Promise<void> | null = null;

export function lottieReady() {
  return Object.keys(loaded).length === Object.keys(DATA).length;
}

// Loads lottie-web on demand (it needs a document) and prepares every animation.
// Safe to call many times. If it fails the video still plays, without the Lottie layers.
export function loadLottie(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (!loading) {
    loading = (async () => {
      try {
        const mod = await import("lottie-web/build/player/lottie_light_canvas");
        const lottie = ((mod as { default?: LottiePlayer }).default ?? mod) as LottiePlayer;
        for (const [name, data] of Object.entries(DATA) as [LottieName, (typeof DATA)[LottieName]][]) {
          const canvas = document.createElement("canvas");
          canvas.width = data.w;
          canvas.height = data.h;
          const context = canvas.getContext("2d")!;
          const anim = lottie.loadAnimation({
            renderer: "canvas",
            loop: false,
            autoplay: false,
            // lottie-web keeps its own copy of the data it is given
            animationData: JSON.parse(JSON.stringify(data)),
            rendererSettings: { context, clearCanvas: true, preserveAspectRatio: "xMidYMid meet" },
          } as Parameters<LottiePlayer["loadAnimation"]>[0]);
          loaded[name] = { anim, canvas, frames: data.op - data.ip, fr: data.fr, w: data.w, h: data.h, at: -1 };
        }
      } catch (e) {
        console.warn("Lottie layers unavailable", e);
      }
    })();
  }
  return loading;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Draws animation `name` at local time `lt` seconds, centred on (x, y), `size` px wide.
 * Before 0 or after the end nothing is drawn, unless `loop` is set.
 * Returns false when the animation is not loaded, so callers can draw a plain fallback.
 */
export function drawLottie(ctx: Ctx, name: LottieName, lt: number, x: number, y: number, size: number, opts: { loop?: boolean; alpha?: number; rot?: number } = {}) {
  const e = loaded[name];
  if (!e) return false;
  let f = lt * e.fr;
  if (opts.loop) f = ((f % e.frames) + e.frames) % e.frames;
  else if (f < 0 || f >= e.frames - 0.01) return true;
  if (e.at !== f) {
    e.anim.goToAndStop(f, true);
    e.at = f;
  }
  const h = (size * e.h) / e.w;
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= Math.max(0, Math.min(1, opts.alpha));
  ctx.translate(x, y);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.drawImage(e.canvas, -size / 2, -h / 2, size, h);
  ctx.restore();
  return true;
}
