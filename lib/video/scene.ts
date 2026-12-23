// Deterministic Santa video: draw(ctx, t) renders the frame at time t (seconds).
// The same function drives live playback and offline MP4 export.
import type { Kid } from "../letter";
import { christmasYear, DEFAULT_DEED, DEFAULT_WISH, NICE_LIST_NAMES } from "../letter";
import { drawLottie, loadLottie } from "./lottie";
import { loadClips, loadStills, sceneImage } from "./clips";

export const W = 1280;
export const H = 720;
export const FPS = 30;
export const DURATION = 51.2; // two passes of the tune at 150 bpm

// scene boundaries
export const T = { book: 7, report: 16, wish: 25, sleigh: 33, santa: 42 };

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const C = {
  night: "#081826",
  night2: "#123247",
  pine: "#14342b",
  pine2: "#1d4535",
  berry: "#a8232b",
  berryDeep: "#7a1419",
  gold: "#e8c766",
  goldDeep: "#b8902f",
  snow: "#fdf9f0",
  ink: "#1e2b4a",
  paper: "#f8f1e3",
  skin: "#f2c4a0",
  green: "#1d6b45",
};

const F = {
  serif: (s: number) => `${s}px "Young Serif", Georgia, serif`,
  hand: (s: number, w = 500) => `${w} ${s}px Caveat, cursive`,
  script: (s: number) => `${s}px "Homemade Apple", cursive`,
  mono: (s: number, w = 700) => `${w} ${s}px "Courier Prime", monospace`,
};

export const FONT_LOADS = [F.serif(40), F.hand(40), F.hand(40, 700), F.script(40), F.mono(20), F.mono(20, 400)];

// Loads everything the video draws with: the fonts and the Lottie animations.
export async function loadVideoFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  loadClips();
  await Promise.all([...FONT_LOADS.map((f) => document.fonts.load(f).catch(() => null)), loadLottie(), loadStills()]);
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x: number) => {
  x = clamp(x);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const back = (x: number) => {
  x = clamp(x);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const rand = (i: number, s: number) => {
  const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// ---------- text helpers ----------

function wrapLines(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}

function fitFont(ctx: Ctx, text: string, font: (s: number) => string, size: number, maxW: number) {
  let s = size;
  ctx.font = font(s);
  while (ctx.measureText(text).width > maxW && s > 12) {
    s -= 2;
    ctx.font = font(s);
  }
  return s;
}

function caption(ctx: Ctx, text: string, y: number, a: number, opts: { size?: number; color?: string; font?: (s: number) => string; rise?: number; x?: number; maxW?: number } = {}) {
  if (a <= 0) return;
  const { size = 46, color = C.snow, font = F.serif, rise = 18, x: cx = W / 2, maxW = W - 160 } = opts;
  ctx.save();
  fitFont(ctx, text, font, size, maxW);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,.5)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = color;
  // words rise in one after another
  const words = text.split(" ");
  const space = ctx.measureText(" ").width;
  const widths = words.map((w) => ctx.measureText(w).width);
  let x = cx - (widths.reduce((s, w) => s + w, 0) + space * (words.length - 1)) / 2;
  const k = words.length > 1 ? Math.min(0.12, 0.5 / (words.length - 1)) : 0;
  words.forEach((w, i) => {
    const wa = clamp((a - i * k) / (1 - (words.length - 1) * k));
    if (wa > 0) {
      ctx.globalAlpha = wa;
      ctx.fillText(w, x, y + (1 - easeOut(wa)) * rise);
    }
    x += widths[i] + space;
  });
  ctx.restore();
}

// ---------- shared art ----------

function star(ctx: Ctx, x: number, y: number, r: number, col: string, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = col;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function sparkles(ctx: Ctx, x: number, y: number, p: number, n = 10, spread = 120, col = C.gold) {
  if (p <= 0 || p >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(i, 7);
    const d = easeOut(p) * spread * (0.6 + rand(i, 6) * 0.6);
    ctx.globalAlpha = 1 - p;
    star(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 6 + rand(i, 2) * 8, col, p * 3);
  }
  ctx.globalAlpha = 1;
}

function check(ctx: Ctx, x: number, y: number, s: number, p: number, col: string) {
  if (p <= 0) return;
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 6 * s;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const pts = [
    [x, y],
    [x + 12 * s, y + 13 * s],
    [x + 36 * s, y - 20 * s],
  ];
  const l1 = Math.hypot(12, 13), l2 = Math.hypot(24, 33), tot = l1 + l2;
  const d = p * tot;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (d <= l1) {
    const k = d / l1;
    ctx.lineTo(x + 12 * s * k, y + 13 * s * k);
  } else {
    ctx.lineTo(pts[1][0], pts[1][1]);
    const k = (d - l1) / l2;
    ctx.lineTo(pts[1][0] + 24 * s * k, pts[1][1] - 33 * s * k);
  }
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function stamp(ctx: Ctx, text: string[], x: number, y: number, p: number, col: string, rot: number) {
  if (p <= 0) return;
  const s = 1 + (1 - back(p)) * 1.6;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.globalAlpha = clamp(p * 3) * 0.92;
  ctx.font = F.mono(40);
  const w = Math.max(...text.map((l) => ctx.measureText(l).width)) + 56;
  const h = text.length * 46 + 28;
  ctx.strokeStyle = col;
  ctx.lineWidth = 6;
  roundRect(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundRect(ctx, -w / 2 + 9, -h / 2 + 9, w - 18, h - 18, 6);
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  text.forEach((l, i) => ctx.fillText(l, 0, -((text.length - 1) * 46) / 2 + i * 46 + 2));
  ctx.restore();
}

// The child's photo as a taped polaroid. (x, y) is the centre of the photo area.
type Photo = CanvasImageSource;
function polaroid(ctx: Ctx, photo: Photo, x: number, y: number, size: number, rot: number, a = 1) {
  if (a <= 0) return;
  const pad = size * 0.07, foot = size * 0.24;
  ctx.save();
  ctx.globalAlpha *= clamp(a);
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.fillRect(-size / 2 - pad + 6, -size / 2 - pad + 8, size + pad * 2, size + pad + foot);
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(-size / 2 - pad, -size / 2 - pad, size + pad * 2, size + pad + foot);
  ctx.drawImage(photo, -size / 2, -size / 2, size, size);
  ctx.strokeStyle = "rgba(0,0,0,.12)";
  ctx.lineWidth = 1;
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  // tape
  ctx.rotate(-0.08);
  ctx.fillStyle = "rgba(240,228,190,.82)";
  ctx.fillRect(-size * 0.22, -size / 2 - pad - 12, size * 0.44, 24);
  ctx.restore();
}

// ---------- polish: light, depth and type ----------

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a).toFixed(3)})`;
};

function makeCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  if (typeof document !== "undefined") return Object.assign(document.createElement("canvas"), { width: w, height: h });
  return null;
}

// A warm pool of light.
function glow(ctx: Ctx, x: number, y: number, r: number, col: string, a: number) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

// Slowly turning beams of light behind a hero moment.
function lightRays(ctx: Ctx, x: number, y: number, t: number, a: number, col = "#ffe29a", n = 14, len = 720) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.translate(x, y);
  ctx.rotate(t * 0.1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, len);
  g.addColorStop(0, rgba(col, 0.2 * a));
  g.addColorStop(0.5, rgba(col, 0.07 * a));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const w = 0.07 + 0.05 * rand(i, 11);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, len, ang - w, ang + w);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function vignette(ctx: Ctx, strength = 0.5) {
  const g = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.32, W / 2, H / 2, W * 0.7);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(3,8,14,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// Big soft foreground flakes, drawn from one pre-blurred sprite.
let flakeSprite: HTMLCanvasElement | OffscreenCanvas | null | undefined;
function softFlakes(ctx: Ctx, t: number, n = 14, alpha = 0.7) {
  if (flakeSprite === undefined) {
    flakeSprite = makeCanvas(64, 64);
    const c = flakeSprite?.getContext("2d") as Ctx | null;
    if (c) {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,.75)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }
  }
  if (!flakeSprite) return;
  for (let i = 0; i < n; i++) {
    const sp = 60 + rand(i, 13) * 70;
    const r = 10 + rand(i, 14) * 18;
    const x = (rand(i, 15) * W + Math.sin(t * 0.9 + i * 3) * 46 + W) % W;
    const y = ((rand(i, 16) * (H + 120) + t * sp) % (H + 120)) - 60;
    ctx.globalAlpha = alpha * (0.3 + rand(i, 17) * 0.5);
    ctx.drawImage(flakeSprite as CanvasImageSource, x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

// A burst of gold light from the Lottie set, with the plain canvas sparkles as a fallback.
function burstAt(ctx: Ctx, lt: number, x: number, y: number, size: number, n = 12) {
  if (!drawLottie(ctx, "burst", lt, x, y, size)) sparkles(ctx, x, y, clamp(lt / 1.2), n, size * 0.4);
}

// Gold lettering whose letters pop in one after another, then catch a moving glint of light.
function goldText(ctx: Ctx, text: string, x: number, y: number, size: number, maxW: number, p: number, t: number, font: (s: number) => string = F.script) {
  if (p <= 0) return;
  const s = fitFont(ctx, text, font, size, maxW);
  ctx.font = font(s);
  const total = ctx.measureText(text).width;
  const chars = [...text];
  const n = chars.length;
  const left = x - total / 2;
  const grad = ctx.createLinearGradient(0, y - s * 0.7, 0, y + s * 0.3);
  grad.addColorStop(0, "#fff4c9");
  grad.addColorStop(0.45, C.gold);
  grad.addColorStop(1, C.goldDeep);
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let prefix = "";
  const glyphs: { ch: string; x: number; a: number }[] = [];
  chars.forEach((ch, i) => {
    const gx = left + ctx.measureText(prefix).width;
    prefix += ch;
    const d = n > 1 ? (i / (n - 1)) * 0.55 : 0;
    glyphs.push({ ch, x: gx, a: clamp((p - d) / 0.45) });
  });
  // glow pass, then the gold, then the glint
  for (const pass of [0, 1, 2]) {
    for (const g of glyphs) {
      if (g.a <= 0) continue;
      ctx.save();
      ctx.globalAlpha = g.a;
      const lift = (1 - back(g.a)) * s * 0.35;
      ctx.translate(g.x, y + lift);
      if (pass === 0) {
        ctx.shadowColor = "rgba(255,210,110,.75)";
        ctx.shadowBlur = s * 0.45;
        ctx.fillStyle = "rgba(255,214,120,.35)";
        ctx.fillText(g.ch, 0, 0);
      } else if (pass === 1) {
        ctx.shadowColor = "rgba(0,0,0,.35)";
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = grad;
        ctx.fillText(g.ch, 0, 0);
      } else if (p >= 1) {
        const sweep = ((t * 0.45) % 1.4) - 0.2; // 0..1 across the word, then a pause
        const sx = left + sweep * total - g.x;
        const sh = ctx.createLinearGradient(sx - s * 0.6, 0, sx + s * 0.6, 0);
        sh.addColorStop(0, "rgba(255,255,255,0)");
        sh.addColorStop(0.5, "rgba(255,255,255,.85)");
        sh.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sh;
        ctx.fillText(g.ch, 0, 0);
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---------- characters ----------

function quill(ctx: Ctx, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.7 + Math.sin(t * 22) * 0.05);
  ctx.fillStyle = "#f4f1ea";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-26, -70, 8, -150);
  ctx.quadraticCurveTo(30, -70, 0, 0);
  ctx.fill();
  ctx.strokeStyle = "#b9b2a4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(7, -140);
  ctx.stroke();
  ctx.restore();
}

// ---------- scenes ----------

// ---------- main ----------

export type DrawOpts = { watermark?: boolean; brand?: string; photo?: CanvasImageSource | null };

// ---------- 3D scenes: animated clips with the personal parts drawn on top ----------

function backdrop(ctx: Ctx, i: number) {
  const img = sceneImage(i);
  if (img) {
    ctx.drawImage(img, 0, 0, W, H);
    return;
  }
  // the scene picture is still loading: a plain night sky, never the old drawn scenes
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0b1a33");
  g.addColorStop(1, "#1d3a5c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// a soft dark band behind text near an edge, so it reads on any picture
function shade(ctx: Ctx, y0: number, y1: number, a = 0.45) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, `rgba(5,10,24,${a})`);
  g.addColorStop(1, "rgba(5,10,24,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
}

function paperCard(ctx: Ctx, w: number, h: number, header?: string) {
  ctx.fillStyle = "rgba(0,0,0,.32)";
  roundRect(ctx, -w / 2 + 8, -h / 2 + 12, w, h, 18);
  ctx.fill();
  ctx.fillStyle = C.paper;
  roundRect(ctx, -w / 2, -h / 2, w, h, 18);
  ctx.fill();
  if (header) {
    ctx.save();
    roundRect(ctx, -w / 2, -h / 2, w, h, 18);
    ctx.clip();
    ctx.fillStyle = C.berry;
    ctx.fillRect(-w / 2, -h / 2, w, 62);
    ctx.restore();
    ctx.fillStyle = "#fff";
    ctx.font = F.mono(24);
    ctx.textAlign = "left";
    ctx.fillText(header, -w / 2 + 28, -h / 2 + 41);
  }
}

function scene3dIntro(ctx: Ctx, t: number, kid: Kid) {
  backdrop(ctx, 0);
  shade(ctx, 0, 380, 0.4);
  lightRays(ctx, W / 2, 300, t, 0.8 * easeOut(prog(t, 2.8, 4.2)));
  caption(ctx, "A special delivery from", 95, prog(t, 0.6, 1.5), { size: 40, color: "#e6f3f8" });
  caption(ctx, "the North Pole", 155, prog(t, 1.1, 2.0), { size: 66 });
  caption(ctx, "for", 222, prog(t, 2.4, 3.0), { size: 36, font: F.hand, color: "#e6f3f8" });
  burstAt(ctx, t - 3.0, W / 2, 300, 640, 14);
  goldText(ctx, kid.name, W / 2, 300, 112, 960, prog(t, 2.8, 4.0), t);
  drawLottie(ctx, "twinkle", t - 4.1, W / 2 - 250, 262, 72, { loop: true });
  drawLottie(ctx, "twinkle", t - 4.8, W / 2 + 260, 338, 58, { loop: true });
}

function scene3dBook(ctx: Ctx, t: number, kid: Kid, photo?: Photo) {
  const u = t - T.book;
  backdrop(ctx, 1);
  const cx = 890, cy = 405, pw = 440, ph = 540;
  const slide = easeOut(prog(u, 0.3, 1.2));
  caption(ctx, u < 4.6 ? "Santa opened the Nice List..." : "...and checked it twice!", 78, u < 4.6 ? prog(u, 0.5, 1.1) : prog(u, 4.6, 5.1), { x: cx, maxW: 600, size: 42 });
  if (slide <= 0) return;
  ctx.save();
  ctx.translate(cx + (1 - slide) * 520, cy);
  ctx.rotate(0.035 + (1 - slide) * 0.2);
  paperCard(ctx, pw, ph);
  // ribbon bookmark
  ctx.fillStyle = C.berry;
  ctx.beginPath();
  ctx.moveTo(pw / 2 - 70, -ph / 2);
  ctx.lineTo(pw / 2 - 40, -ph / 2);
  ctx.lineTo(pw / 2 - 40, -ph / 2 + 70);
  ctx.lineTo(pw / 2 - 55, -ph / 2 + 58);
  ctx.lineTo(pw / 2 - 70, -ph / 2 + 70);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = C.berry;
  ctx.font = F.serif(40);
  ctx.fillText("The Nice List", 0, -ph / 2 + 64);
  ctx.fillStyle = C.ink;
  ctx.font = F.hand(26);
  ctx.fillText(`Christmas ${christmasYear()}`, 0, -ph / 2 + 98);
  ctx.textAlign = "left";
  const x0 = -pw / 2 + 36, x1 = pw / 2 - 36, top = -ph / 2 + 150, lh = 46, KID = 4;
  for (let i = 0; i < 8; i++) {
    const ly = top + i * lh;
    ctx.strokeStyle = "rgba(120,150,190,.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, ly + 9);
    ctx.lineTo(x1, ly + 9);
    ctx.stroke();
    if (i === KID) continue;
    ctx.fillStyle = C.ink;
    ctx.font = F.hand(30);
    ctx.fillText(NICE_LIST_NAMES[(i * 7 + 4) % NICE_LIST_NAMES.length], x0 + 10, ly);
    check(ctx, x1 - 70, ly - 8, 0.55, 1, C.pine2);
    check(ctx, x1 - 44, ly - 8, 0.55, 1, C.pine2);
  }
  // the child's line
  const ly = top + KID * lh + 4;
  const write = prog(u, 2.0, 3.8);
  ctx.font = F.hand(50, 700);
  const maxName = pw - 170;
  const nameW = Math.min(ctx.measureText(kid.name).width, maxName);
  ctx.fillStyle = `rgba(255,232,120,${0.9 * prog(u, 1.8, 2.2)})`;
  roundRect(ctx, x0 - 2, ly - 40, nameW + 28, 52, 8);
  ctx.fill();
  glow(ctx, x0 + nameW / 2, ly - 14, 160, "#ffe08a", 0.35 * prog(u, 2.0, 2.6));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 - 4, ly - 70, 20 + nameW * write, 100);
  ctx.clip();
  fitFont(ctx, kid.name, (s) => F.hand(s, 700), 50, maxName);
  ctx.fillStyle = C.berry;
  ctx.fillText(kid.name, x0 + 10, ly);
  ctx.restore();
  if (write > 0 && write < 1) quill(ctx, x0 + 12 + nameW * write, ly + 4 + Math.sin(u * 30) * 3, u);
  check(ctx, x1 - 76, ly - 12, 0.9, prog(u, 4.6, 5.0), C.berry);
  check(ctx, x1 - 42, ly - 12, 0.9, prog(u, 5.2, 5.6), C.berry);
  star(ctx, x0 - 18, ly - 16, 15 * back(prog(u, 5.6, 6.1)), C.goldDeep);
  if (photo) polaroid(ctx, photo, -pw / 2 - 6, -ph / 2 + 56, 108, -0.12, easeOut(prog(u, 1.3, 2.0)));
  ctx.restore();
  // these sit in frame space; the card is only slightly turned so they line up closely enough
  burstAt(ctx, u - 5.4, cx + pw / 2 - 74, cy + ly + 6, 380, 12);
  drawLottie(ctx, "badge", u - 5.8, cx + pw / 2 - 10, cy + ph / 2 - 40, 130);
  drawLottie(ctx, "twinkle", u - 6.3, cx - pw / 2 + 20, cy + ly - 8, 58, { loop: true });
}

function scene3dReport(ctx: Ctx, t: number, kid: Kid, photo?: Photo) {
  const u = t - T.report;
  backdrop(ctx, 2);
  shade(ctx, 0, 150, 0.35);
  caption(ctx, `My elves sent me a report about you, ${kid.name}.`, 66, prog(u, 0.3, 0.9), { x: 400, maxW: 720, size: 38 });
  const slide = easeOut(prog(u, 0.2, 1.0));
  const shake = u > 5.6 && u < 5.85 ? Math.sin(u * 160) * 6 : 0;
  const cx = 375, cy = 410, cw = 640, ch = 470;
  ctx.save();
  ctx.translate(cx + shake - (1 - slide) * 700, cy);
  ctx.rotate(-0.03);
  paperCard(ctx, cw, ch, "SCOUT ELF REPORT");
  ctx.fillStyle = "#fff";
  ctx.font = F.mono(14, 400);
  ctx.textAlign = "right";
  ctx.fillText(`FILE NP-${christmasYear()}-${(kid.name.length * 7919 + 1224) % 99999}`, cw / 2 - 24, -ch / 2 + 39);
  ctx.textAlign = "left";
  const rows: [string, string][] = [["NAME", kid.name]];
  if (kid.age) rows.push(["AGE", kid.age]);
  if (kid.city) rows.push(["HOMETOWN", kid.city]);
  rows.forEach(([k, v], i) => {
    const y = -ch / 2 + 108 + i * 44;
    ctx.fillStyle = C.ink;
    ctx.font = F.mono(17);
    ctx.fillText(`${k}:`, -cw / 2 + 30, y);
    fitFont(ctx, v, (s) => F.hand(s, 700), 34, photo ? 270 : 400);
    ctx.fillText(v, -cw / 2 + 170, y + 2);
  });
  const oy = -ch / 2 + 108 + 3 * 44 + 16;
  ctx.font = F.mono(17);
  ctx.fillStyle = C.ink;
  ctx.fillText("OBSERVED:", -cw / 2 + 30, oy);
  const deedText = `You ${kid.deed}!`;
  ctx.font = F.hand(38);
  const lines = wrapLines(ctx, deedText, cw - 70);
  const chars = Math.floor(deedText.length * prog(u, 1.4, 4.6));
  let used = 0;
  lines.slice(0, 3).forEach((ln, i) => {
    const show = ln.slice(0, Math.max(0, chars - used));
    used += ln.length + 1;
    ctx.fillStyle = C.ink;
    ctx.fillText(show, -cw / 2 + 34, oy + 48 + i * 44);
  });
  if (photo) polaroid(ctx, photo, cw / 2 - 100, -ch / 2 + 150, 120, 0.05, prog(u, 0.9, 1.4));
  ctx.restore();
  const sx = cx + cw / 2 - 120, sy = cy + ch / 2 - 70;
  stamp(ctx, ["VERY", "NICE!"], sx, sy, prog(u, 5.4, 5.75), C.berry, -0.2);
  burstAt(ctx, u - 5.6, sx, sy, 460, 14);
}

function scene3dWish(ctx: Ctx, t: number, kid: Kid) {
  const u = t - T.wish;
  backdrop(ctx, 3);
  shade(ctx, H, H - 150, 0.5);
  caption(ctx, "Your wish made it to the workshop!", 672, prog(u, 0.3, 0.9), { size: 44 });
  const tagP = easeOut(prog(u, 0.5, 1.3));
  // the tag hangs from the gift's bow on a gold string
  const bx = 960, by = 300, tx = 820, ty = 175, tw = 520, th = 230;
  if (tagP > 0) {
    ctx.save();
    ctx.globalAlpha = tagP;
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo((bx + tx + tw / 2 - 40) / 2, by + 30, tx + tw / 2 - 40, ty + 10);
    ctx.stroke();
    ctx.translate(tx, ty - (1 - tagP) * 60);
    ctx.rotate(-0.05 + (1 - tagP) * -0.3);
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath();
    ctx.moveTo(-tw / 2 + 60 + 8, -th / 2 + 12);
    ctx.lineTo(tw / 2 + 8, -th / 2 + 12);
    ctx.lineTo(tw / 2 + 8, th / 2 + 12);
    ctx.lineTo(-tw / 2 + 60 + 8, th / 2 + 12);
    ctx.lineTo(-tw / 2 + 8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    ctx.moveTo(-tw / 2 + 60, -th / 2);
    ctx.lineTo(tw / 2, -th / 2);
    ctx.lineTo(tw / 2, th / 2);
    ctx.lineTo(-tw / 2 + 60, th / 2);
    ctx.lineTo(-tw / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#7a1419";
    ctx.beginPath();
    ctx.arc(-tw / 2 + 40, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.green;
    ctx.font = F.mono(20);
    ctx.textAlign = "left";
    ctx.fillText("WISH RECEIVED", -tw / 2 + 90, -th / 2 + 44);
    ctx.fillStyle = C.ink;
    ctx.font = F.hand(44, 700);
    const lines = wrapLines(ctx, kid.wish, tw - 130).slice(0, 2);
    lines.forEach((l, i) => ctx.fillText(l, -tw / 2 + 90, -th / 2 + 98 + i * 46));
    ctx.font = F.hand(30);
    ctx.fillStyle = C.berry;
    ctx.fillText(`for ${kid.name}`, -tw / 2 + 90, th / 2 - 24);
    ctx.restore();
  }
  stamp(ctx, ["APPROVED", "BY SANTA"], tx + 150, ty + 70, prog(u, 2.8, 3.15) * 0.8, C.green, 0.14);
  burstAt(ctx, u - 3.0, tx + 150, ty + 70, 400, 12);
  glow(ctx, bx, 470, 300, "#fff0b0", 0.35 * clamp(prog(u, 4.2, 4.8) - prog(u, 7.0, 7.8)));
  burstAt(ctx, u - 4.25, bx, 450, 560, 16);
  drawLottie(ctx, "confetti", u - 4.3, 820, 360, 1160);
}

function scene3dSleigh(ctx: Ctx, t: number, kid: Kid) {
  const u = t - T.sleigh;
  backdrop(ctx, 4);
  shade(ctx, 0, 130, 0.3);
  caption(ctx, "Santa's sleigh is on its way!", 62, prog(u, 0.3, 0.9), { size: 42 });
  // the camera follows the sleigh, so the label sits in a corner rather than pinned to the house
  const hx = 1045;
  const p = back(prog(u, 1.4, 2.1));
  if (p > 0.01) {
    const city = kid.city || "your house";
    const line2 = `${kid.name}'s house`;
    ctx.save();
    ctx.font = F.hand(34, 700);
    const s1 = fitFont(ctx, city, (s) => F.hand(s, 700), 36, 320);
    ctx.font = F.hand(s1, 700);
    const w1 = ctx.measureText(city).width;
    ctx.font = F.hand(28);
    const w = Math.max(w1, ctx.measureText(line2).width, 150) + 48;
    const bh = 122, bx = W - 40 - w, by = 580;
    ctx.translate(bx + w, by + bh / 2);
    ctx.scale(p, p);
    ctx.translate(-w, -bh / 2);
    ctx.fillStyle = "rgba(0,0,0,.3)";
    roundRect(ctx, 5, 6, w, bh, 16);
    ctx.fill();
    ctx.fillStyle = C.paper;
    roundRect(ctx, 0, 0, w, bh, 16);
    ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = C.green;
    ctx.font = F.mono(16);
    ctx.fillText("NEXT STOP", 24, 30);
    ctx.fillStyle = C.berry;
    ctx.font = F.hand(s1, 700);
    ctx.fillText(city, 24, 70);
    ctx.fillStyle = C.ink;
    ctx.font = F.hand(28);
    ctx.fillText(line2, 24, 104);
    ctx.restore();
  }
  drawLottie(ctx, "twinkle", u - 2.2, W - 58, 580, 52, { loop: true });
  glow(ctx, hx - 120, 520, 280, "#ffd36b", 0.3 * prog(u, 6.6, 7.4));
}

function scene3dSanta(ctx: Ctx, t: number, kid: Kid) {
  const u = t - T.santa;
  backdrop(ctx, 5);
  const lx = 70;
  const a1 = prog(u, 0.6, 1.2), a2 = prog(u, 1.2, 1.8), a3 = prog(u, 1.8, 2.6);
  ctx.save();
  ctx.textAlign = "left";
  ctx.shadowColor = "rgba(0,0,0,.45)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = C.snow;
  ctx.font = F.serif(50);
  ctx.globalAlpha = a1;
  ctx.fillText("See you on", lx, 170);
  ctx.globalAlpha = a2;
  ctx.fillText("Christmas Eve,", lx, 232);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  const nm = `${kid.name}!`;
  fitFont(ctx, nm, F.script, 70, 450);
  goldText(ctx, nm, lx + Math.min(ctx.measureText(nm).width, 450) / 2, 318, 70, 450, a3, t);
  ctx.shadowColor = "rgba(0,0,0,.45)";
  ctx.shadowBlur = 14;
  ctx.globalAlpha = prog(u, 3.2, 3.6);
  ctx.fillStyle = "#fff3e6";
  ctx.font = F.serif(58);
  ctx.fillText("Ho ho ho!", lx, 420);
  ctx.restore();
  const sig = prog(u, 5.0, 6.4);
  if (sig > 0) {
    ctx.save();
    ctx.font = F.script(40);
    const sw = ctx.measureText("Love, Santa").width;
    ctx.beginPath();
    ctx.rect(lx, 440, sw * sig + 10, 90);
    ctx.clip();
    ctx.shadowColor = "rgba(0,0,0,.4)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = C.snow;
    ctx.fillText("Love, Santa", lx, 500);
    ctx.restore();
  }
  burstAt(ctx, u - 3.1, lx + 150, 410, 440, 14);
  drawLottie(ctx, "confetti", u - 3.2, 560, 330, 1150);
  if (kid.pet) {
    ctx.save();
    ctx.globalAlpha = prog(u, 6.4, 7.0);
    ctx.fillStyle = "#e6f3f8";
    ctx.shadowColor = "rgba(0,0,0,.45)";
    ctx.shadowBlur = 10;
    const ps = `P.S. Give ${kid.pet} a hug from me!`;
    fitFont(ctx, ps, (s) => F.hand(s), 30, 470);
    ctx.textAlign = "left";
    ctx.fillText(ps, lx, 545);
    ctx.restore();
  }
}

const STARTS = [0, T.book, T.report, T.wish, T.sleigh, T.santa];
const XFADE = 0.45; // half the length of a scene change, in seconds

function drawScene(ctx: Ctx, i: number, t: number, k: Kid, photo?: Photo) {
  ctx.save();
  ctx.textBaseline = "alphabetic";
  // a slow camera push-in across each scene
  const z = 1 + 0.045 * easeInOut(prog(t, STARTS[i] - XFADE, (STARTS[i + 1] ?? DURATION) + XFADE));
  ctx.translate(W / 2, H / 2);
  ctx.scale(z, z);
  ctx.translate(-W / 2, -H / 2);
  if (i === 0) scene3dIntro(ctx, t, k);
  else if (i === 1) scene3dBook(ctx, t, k, photo);
  else if (i === 2) scene3dReport(ctx, t, k, photo);
  else if (i === 3) scene3dWish(ctx, t, k);
  else if (i === 4) scene3dSleigh(ctx, t, k);
  else scene3dSanta(ctx, t, k);
  ctx.restore();
  // the clips bring their own snow; a few soft foreground flakes add depth
  if (i === 0 || i === 4) softFlakes(ctx, t, 10, 0.5);
}

let scratch: HTMLCanvasElement | OffscreenCanvas | null | undefined;

export function draw(ctx: Ctx, t: number, kid: Kid, opts: DrawOpts = {}) {
  const k: Kid = { ...kid, name: kid.name || "Little One", deed: kid.deed || DEFAULT_DEED, wish: kid.wish || DEFAULT_WISH };
  const photo = opts.photo ?? undefined;
  let i = 0;
  for (let s = 1; s < STARTS.length; s++) if (t >= STARTS[s]) i = s;
  drawScene(ctx, i, t, k, photo);

  // Scene changes cross-dissolve with a warm flash of light instead of dipping to black.
  for (let s = 1; s < STARTS.length; s++) {
    const d = t - STARTS[s];
    if (Math.abs(d) >= XFADE) continue;
    const a = easeInOut((d + XFADE) / (2 * XFADE)); // 0 -> 1 across the change
    if (scratch === undefined) scratch = makeCanvas(W, H);
    const sc = scratch?.getContext("2d") as Ctx | null | undefined;
    if (sc) {
      // draw the scene that is not current onto the scratch canvas and blend it over
      const other = d < 0 ? s : s - 1;
      sc.setTransform(1, 0, 0, 1, 0, 0);
      sc.globalAlpha = 1;
      sc.globalCompositeOperation = "source-over";
      drawScene(sc, other, t, k, photo);
      ctx.save();
      ctx.globalAlpha = d < 0 ? a : 1 - a;
      ctx.drawImage(scratch as CanvasImageSource, 0, 0);
      ctx.restore();
    } else {
      ctx.fillStyle = `rgba(5,12,20,${clamp(1 - Math.abs(d) / XFADE)})`;
      ctx.fillRect(0, 0, W, H);
    }
    glow(ctx, W / 2, H / 2, W * 0.75, "#ffe2a8", 0.16 * (1 - Math.abs(d) / XFADE));
  }

  vignette(ctx, 0.3);

  // fade in from and out to black
  const dip = Math.max(1 - t / 0.6, 1 - (DURATION - t) / 1.2);
  if (dip > 0) {
    ctx.fillStyle = `rgba(5,12,20,${clamp(dip)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // "PREVIEW" repeated diagonally over the free preview, so a screen recording isn't the real thing.
  // Paid exports never draw it. Light letters with a dark edge, to show on snow and night sky alike.
  if (opts.watermark) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-0.42);
    ctx.font = F.mono(64);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(5,12,20,.16)";
    ctx.fillStyle = "rgba(255,255,255,.26)";
    for (let row = -3; row <= 3; row++) {
      for (let col = -2; col <= 2; col++) {
        const x = col * 440 + (row % 2 ? 220 : 0), y = row * 170;
        ctx.strokeText("PREVIEW", x, y);
        ctx.fillText("PREVIEW", x, y);
      }
    }
    ctx.restore();
  }
  if (opts.brand) {
    ctx.save();
    ctx.font = F.mono(16);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.fillText(opts.brand, W - 24, H - 22);
    ctx.restore();
  }
}
