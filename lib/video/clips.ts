// The 3D scenes behind the Santa video.
// Six short animated clips (made once with Higgsfield) play behind everything the renderer draws:
// the child's name, the Nice List, the elf report, the wish tag and the photo are all drawn on top in
// the browser, so a new order never needs a new clip.
// Each scene also has a still picture, used until its clip can show a frame (and if a clip fails).

export const CLIP_STARTS = [0, 7, 16, 25, 33, 42];
// usable length of each clip, a little under its real length so we never ask for a frame past the end
export const CLIP_LENGTHS = [8.0, 9.0, 9.0, 8.0, 9.0, 10.0];
const N = CLIP_STARTS.length;
const clipSrc = (i: number) => `/video/3d/scene${i + 1}.mp4`;
const stillSrc = (i: number) => `/video/3d/scene${i + 1}.jpg`;

type Clip = { video: HTMLVideoElement; ok: boolean };
const clips: (Clip | null)[] = Array(N).fill(null);
const stills: (HTMLImageElement | null)[] = Array(N).fill(null);
let stillsLoading: Promise<void> | null = null;

const isBrowser = () => typeof document !== "undefined";

export function localTime(i: number, t: number) {
  return Math.min(CLIP_LENGTHS[i] - 0.05, Math.max(0, t - CLIP_STARTS[i]));
}

// The stills are small and load first, so the poster and the first second always have a picture.
export function loadStills(): Promise<void> {
  if (!isBrowser()) return Promise.resolve();
  if (!stillsLoading) {
    stillsLoading = Promise.all(
      Array.from({ length: N }, (_, i) =>
        new Promise<void>((res) => {
          const img = new Image();
          img.decoding = "async";
          img.onload = () => {
            stills[i] = img;
            res();
          };
          img.onerror = () => res();
          img.src = stillSrc(i);
        })
      )
    ).then(() => undefined);
  }
  return stillsLoading;
}

function clip(i: number): Clip | null {
  if (!isBrowser()) return null;
  if (!clips[i]) {
    const v = document.createElement("video");
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.setAttribute("playsinline", "");
    v.setAttribute("muted", "");
    v.preload = "auto";
    v.crossOrigin = "anonymous";
    // Some mobile browsers only decode frames of a video that is in the page, so it sits there unseen.
    Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", opacity: "0", pointerEvents: "none" });
    const c: Clip = { video: v, ok: true };
    v.addEventListener("error", () => (c.ok = false));
    v.src = clipSrc(i);
    document.body.appendChild(v);
    clips[i] = c;
  }
  return clips[i];
}

// Starts loading the clips, the first scenes first. Nothing waits on this.
export function loadClips() {
  if (!isBrowser()) return;
  for (let i = 0; i < N; i++) clip(i);
}

/** The picture to draw for scene i: the clip's current frame when it has one, else the still. */
export function sceneImage(i: number): CanvasImageSource | null {
  const c = clips[i];
  if (c && c.ok && c.video.readyState >= 2 && !c.video.seeking) return c.video;
  return stills[i];
}

const XF = 0.45; // matches the cross-dissolve in scene.ts
function scenesAt(t: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < N; i++) {
    const end = i + 1 < N ? CLIP_STARTS[i + 1] : Infinity;
    if (t >= CLIP_STARTS[i] - XF && t < end + XF) out.push(i);
  }
  return out;
}

function seekOne(v: HTMLVideoElement, to: number, timeoutMs: number): Promise<void> {
  return new Promise((res) => {
    if (Math.abs(v.currentTime - to) < 0.001 && v.readyState >= 2) return res();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      v.removeEventListener("seeked", finish);
      res();
    };
    v.addEventListener("seeked", finish);
    setTimeout(finish, timeoutMs);
    v.currentTime = to;
  });
}

/** For the file download and poster frames: puts every clip visible at t on exactly the right frame. */
export async function seekClipsTo(t: number, timeoutMs = 4000) {
  if (!isBrowser()) return;
  await Promise.all(
    scenesAt(t).map(async (i) => {
      const c = clip(i);
      if (!c || !c.ok) return;
      const v = c.video;
      if (!v.paused) v.pause();
      if (v.readyState < 1) await new Promise<void>((r) => { v.addEventListener("loadedmetadata", () => r(), { once: true }); setTimeout(r, timeoutMs); });
      await seekOne(v, localTime(i, t), timeoutMs);
    })
  );
}

/** For live playback: keeps the visible clips playing in step with time t, and the rest paused. */
export function syncClips(t: number) {
  if (!isBrowser()) return;
  const live = new Set(scenesAt(t));
  for (let i = 0; i < N; i++) {
    const c = clips[i];
    if (!c || !c.ok) continue;
    const v = c.video;
    if (!live.has(i)) {
      if (!v.paused) v.pause();
      continue;
    }
    const lt = t - CLIP_STARTS[i];
    if (lt < 0 || lt > CLIP_LENGTHS[i] - 0.05) {
      // waiting to come in, or holding its last frame while the next scene dissolves in
      if (!v.paused) v.pause();
      const hold = lt < 0 ? 0 : CLIP_LENGTHS[i] - 0.05;
      if (Math.abs(v.currentTime - hold) > 0.1 && !v.seeking) v.currentTime = hold;
      continue;
    }
    if (Math.abs(v.currentTime - lt) > 0.3 && !v.seeking) v.currentTime = lt;
    if (v.paused) v.play().catch(() => {});
  }
}

export function pauseClips() {
  for (const c of clips) if (c && !c.video.paused) c.video.pause();
}
