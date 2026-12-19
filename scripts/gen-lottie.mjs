// Generates the Lottie animations the Santa video plays (lib/video/lottie/*.json).
// They are authored here in code, so they belong to this project and need no outside license.
// Run: node scripts/gen-lottie.mjs
import fs from "fs";

const FR = 30;
const hex = (h, a = 1) => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
};
const GOLD = "#f3d27a", GOLD2 = "#e8b84a", CREAM = "#fff6d8", BERRY = "#d23a44", MINT = "#8fe3b8", SKY = "#7fd3ff", PLUM = "#b48cff", SNOW = "#ffffff";

// seeded random so the files are stable between runs
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const ease = { o: { x: [0.33], y: [0] }, i: { x: [0.67], y: [1] } };
const easeOut = { o: { x: [0.2], y: [0.8] }, i: { x: [0.35], y: [1] } };
const st = (k) => ({ a: 0, k });
// keyframes: [[t, value], ...]; value may be number or array
function kf(frames, e = ease) {
  const arr = (v) => (Array.isArray(v) ? v : [v]);
  return {
    a: 1,
    k: frames.map(([t, v], i) => (i < frames.length - 1 ? { t, s: arr(v), o: e.o, i: e.i } : { t, s: arr(v) })),
  };
}
const tr = (o = {}) => ({
  ty: "tr",
  p: o.p ?? st([0, 0]),
  a: o.a ?? st([0, 0]),
  s: o.s ?? st([100, 100]),
  r: o.r ?? st(0),
  o: o.o ?? st(100),
  sk: st(0),
  sa: st(0),
});
const fill = (c, o = st(100)) => ({ ty: "fl", c: st(c), o, r: 1 });
const stroke = (c, w, o = st(100)) => ({ ty: "st", c: st(c), o, w: typeof w === "number" ? st(w) : w, lc: 2, lj: 2, ml: 4 });
const ell = (size) => ({ ty: "el", p: st([0, 0]), s: typeof size === "number" ? st([size, size]) : Array.isArray(size) ? st(size) : size, d: 1 });
const rect = (w, h, r = 0) => ({ ty: "rc", p: st([0, 0]), s: st([w, h]), r: st(r), d: 1 });
const starShape = (outer, inner, points = 4) => ({ ty: "sr", sy: 1, d: 1, pt: st(points), p: st([0, 0]), r: st(0), ir: st(inner), is: st(0), or: st(outer), os: st(0) });
const path = (pts, closed = true) => ({ ty: "sh", d: 1, ks: st({ i: pts.map(() => [0, 0]), o: pts.map(() => [0, 0]), v: pts, c: closed }) });
const trim = (s, e) => ({ ty: "tm", s, e, o: st(0), m: 1 });
const group = (it, t) => ({ ty: "gr", it: [...it, tr(t)] });

let ind = 0;
function layer(shapes, ks = {}, ip = 0, op = 9999) {
  return {
    ddd: 0, ind: ++ind, ty: 4, nm: `l${ind}`, sr: 1, ip, op, st: 0, bm: 0,
    ks: { o: ks.o ?? st(100), r: ks.r ?? st(0), p: ks.p ?? st([0, 0, 0]), a: ks.a ?? st([0, 0, 0]), s: ks.s ?? st([100, 100, 100]) },
    ao: 0, shapes,
  };
}
function comp(name, w, h, frames, layers) {
  return { v: "5.7.4", fr: FR, ip: 0, op: frames, w, h, nm: name, ddd: 0, assets: [], layers: layers.reverse(), markers: [] };
}

// A four-point glint: soft halo + sharp cross star.
function glint(size, color = CREAM) {
  return [
    group([ell(size * 0.55), fill(hex(color, 1), st(16))]),
    group([starShape(size / 2, size * 0.07, 4), fill(hex(color))]),
    group([starShape(size * 0.22, size * 0.05, 4), fill(hex(SNOW))], { r: st(45) }),
  ];
}

// 1. burst: a golden starburst (flash, thin shock ring, long rays, flying glints). 1.5 s, 500x500.
function burst() {
  ind = 0;
  const C = [250, 250, 0], L = [];
  L.push(layer([group([ell(90), fill(hex(CREAM))])], { p: st(C), s: kf([[0, [0, 0, 100]], [4, [120, 120, 100]], [14, [20, 20, 100]]], easeOut), o: kf([[0, 100], [5, 90], [14, 0]]) }));
  L.push(layer([group([ell(100), stroke(hex(GOLD), 5)])], { p: st(C), s: kf([[1, [30, 30, 100]], [16, [330, 330, 100]]], easeOut), o: kf([[1, 90], [16, 0]]) }));
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * 360 + (rnd() - 0.5) * 8, len = 110 + rnd() * 90;
    const col = i % 2 === 0 ? CREAM : GOLD;
    L.push(layer([group([path([[0, -30], [0, -30 - len]], false), stroke(hex(col), i % 2 ? 7 : 11), trim(kf([[4, 0], [22, 100]], easeOut), kf([[0, 0], [11, 100]], easeOut))])], { p: st(C), r: st(a) }));
  }
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2, d = 120 + rnd() * 100, s = 30 + rnd() * 34, t0 = 3 + Math.floor(rnd() * 9);
    const col = [CREAM, GOLD, SNOW][i % 3];
    L.push(layer(glint(s, col), {
      p: kf([[t0, [250, 250, 0]], [t0 + 22, [250 + Math.cos(a) * d, 250 + Math.sin(a) * d, 0]]], easeOut),
      s: kf([[t0, [0, 0, 100]], [t0 + 7, [115, 115, 100]], [t0 + 32, [0, 0, 100]]]),
      r: kf([[t0, 0], [t0 + 32, 150]]),
    }));
  }
  return comp("burst", 500, 500, 45, L);
}

// 2. confetti: pieces fly up from the bottom centre and flutter down. 3.2 s, 1000x700.
function confetti() {
  ind = 0;
  const L = [], cols = [GOLD, BERRY, MINT, SKY, PLUM, CREAM, "#ff9a6b"];
  for (let i = 0; i < 46; i++) {
    const col = cols[i % cols.length];
    const x0 = 500 + (rnd() - 0.5) * 120, y0 = 640;
    const peakX = 500 + (rnd() - 0.5) * 900, peakY = 110 + rnd() * 280;
    const endX = peakX + (rnd() - 0.5) * 160, endY = 760 + rnd() * 60;
    const t0 = Math.floor(rnd() * 8), tp = t0 + 16 + Math.floor(rnd() * 8), te = tp + 50 + Math.floor(rnd() * 26);
    const shape = i % 3 === 0 ? [group([ell([20, 20]), fill(hex(col))])] : i % 3 === 1 ? [group([rect(14, 30, 3), fill(hex(col))])] : [group([starShape(16, 7, 5), fill(hex(col))])];
    L.push(layer(shape, {
      p: { a: 1, k: [
        { t: t0, s: [x0, y0, 0], o: { x: [0.1], y: [0.6] }, i: { x: [0.4], y: [1] } },
        { t: tp, s: [peakX, peakY, 0], o: { x: [0.5], y: [0] }, i: { x: [0.7], y: [1] } },
        { t: te, s: [endX, endY, 0] },
      ] },
      r: kf([[t0, rnd() * 180], [te, 360 * (1 + rnd() * 3) * (rnd() > 0.5 ? 1 : -1)]]),
      s: kf([[t0, [100, 100, 100]], [Math.floor((tp + te) / 2), [100, 20, 100]], [te, [100, 100, 100]]]),
      o: kf([[t0, 0], [t0 + 2, 100], [te - 10, 100], [te, 0]]),
    }, t0, te + 1));
  }
  return comp("confetti", 1000, 700, 96, L);
}

// 3. twinkle: a single looping glint. 2 s loop, 120x120.
function twinkle() {
  ind = 0;
  return comp("twinkle", 120, 120, 60, [
    layer(glint(96, CREAM), { p: st([60, 60, 0]), s: kf([[0, [0, 0, 100]], [12, [100, 100, 100]], [24, [0, 0, 100]], [60, [0, 0, 100]]]), r: kf([[0, 0], [24, 90]]) }),
  ]);
}

// 4. snowflake: a six-armed crystal that turns slowly. 6 s loop, 200x200.
function snowflake() {
  ind = 0;
  const arms = [];
  for (let i = 0; i < 6; i++) {
    arms.push(group([
      path([[0, 0], [0, -86]], false),
      path([[0, -34], [-18, -52]], false), path([[0, -34], [18, -52]], false),
      path([[0, -58], [-13, -72]], false), path([[0, -58], [13, -72]], false),
      stroke(hex(SNOW), 6),
    ], { r: st(i * 60) }));
  }
  arms.push(group([starShape(14, 7, 6), fill(hex(SNOW))]));
  return comp("snowflake", 200, 200, 180, [layer(arms, { p: st([100, 100, 0]), r: kf([[0, 0], [180, 60]], { o: { x: [0], y: [0] }, i: { x: [1], y: [1] } }) })]);
}

// 5. badge: a round seal pops in with a drawn check mark and a ring of dots. 1.6 s, 300x300.
function badge() {
  ind = 0;
  const L = [];
  const dots = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    dots.push(group([ell(9), fill(hex(GOLD))], { p: st([Math.cos(a) * 128, Math.sin(a) * 128]) }));
  }
  L.push(layer(dots, { p: st([150, 150, 0]), s: kf([[6, [60, 60, 100]], [20, [100, 100, 100]]], easeOut), o: kf([[6, 0], [12, 100]]), r: kf([[6, -40], [48, 0]]) }));
  L.push(layer([group([starShape(118, 104, 24), fill(hex("#1f7a4d"))]), group([ell(178), stroke(hex(CREAM), 5)])], {
    p: st([150, 150, 0]),
    s: { a: 1, k: [
      { t: 0, s: [0, 0, 100], o: { x: [0.3], y: [0] }, i: { x: [0.6], y: [1.6] } },
      { t: 12, s: [100, 100, 100] },
    ] },
    r: kf([[0, -30], [16, 0]], easeOut),
  }));
  L.push(layer([group([path([[-40, 0], [-12, 28], [44, -32]], false), stroke(hex(SNOW), 18), trim(st(0), kf([[12, 0], [26, 100]], easeOut))])], { p: st([150, 154, 0]) }));
  return comp("badge", 300, 300, 48, L);
}

// 6. dust: a drifting cloud of tiny gold motes, used as magic trails and glows. 4 s loop, 400x400.
function dust() {
  ind = 0;
  const L = [];
  for (let i = 0; i < 26; i++) {
    const x = 60 + rnd() * 280, y = 60 + rnd() * 280, t0 = Math.floor(rnd() * 120), s = 6 + rnd() * 14;
    const keys = [[0, 0], [t0 % 120, 0]];
    const o = { a: 1, k: [] };
    const life = 40 + Math.floor(rnd() * 30);
    const a = t0 % 120;
    o.k = [{ t: 0, s: [0] }, { t: a, s: [0] }, { t: a + life / 2, s: [100] }, { t: a + life, s: [0] }].map((k, j, arr) => (j < arr.length - 1 ? { ...k, o: ease.o, i: ease.i } : k));
    void keys;
    L.push(layer(glint(s, i % 2 ? GOLD : CREAM), { p: kf([[a, [x, y, 0]], [a + life, [x + (rnd() - 0.5) * 40, y - 30 - rnd() * 30, 0]]]), o }));
  }
  return comp("dust", 400, 400, 120, L);
}

fs.mkdirSync("lib/video/lottie", { recursive: true });
const all = { burst: burst(), confetti: confetti(), twinkle: twinkle(), snowflake: snowflake(), badge: badge(), dust: dust() };
for (const [k, v] of Object.entries(all)) fs.writeFileSync(`lib/video/lottie/${k}.json`, JSON.stringify(v, (_k, x) => (typeof x === "number" ? Math.round(x * 1000) / 1000 : x)));
console.log("wrote", Object.keys(all).join(", "));
