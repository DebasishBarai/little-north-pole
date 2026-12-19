// Downloads the six 3D scene clips, and the short landing page sample clip, into public/video/3d before a build.
// The clips were made once with Higgsfield and are kept on its file server; they are copied here at
// build time so the site serves them from its own domain. A missing or wrong download never fails the
// build: the video then shows each scene's still picture (public/video/3d/sceneN.jpg) instead.
import fs from "fs";
import crypto from "crypto";

const BASE = "https://d2ol7oe51mr4n9.cloudfront.net/user_3MHEUoWMBVjRc4Vm2Cn7H5ZItHm";
const CLIPS = [
  // [file, id on the file server, sha256]
  ["scene1.mp4", "ff8c90b7-c88f-48b6-a0f5-954b6a28efdd", "072298695f4f56bcc44d4686c4db2c31cfa40982e412bb2738738c9f59b5fb09"],
  ["scene2.mp4", "5bfe8953-865e-4529-ae55-86ae6bce7fdb", "b3b16b4af49154c0b85b71dfede3d56a512077a10e45b9fa81d00359940d9f4a"],
  ["scene3.mp4", "c2a444ee-badc-48d0-90d2-010d55b4d36d", "efe4bfc7fad2b41a80b5ad964942aa33e31cbfcaa1873e339946a6795d6af4f7"],
  ["scene4.mp4", "2f2d4e77-07e0-4674-936a-a79adb68d061", "f4e98f5e05721ea3a920ba7ecfd475ee84435d206b36379045f917a923854955"],
  ["scene5.mp4", "4baa274f-d0ca-4b98-b9a8-90127c178a8a", "a1e27d34ebe04b42da7e82181182822c7bc1ef7f8c18bf960a14af98e063a30c"],
  ["scene6.mp4", "93a72cd7-9e34-4abd-b4b7-bfcb79d4a351", "93390bdda51db089501a64a074cdb201dc1dd00bcffac213df87411f8e4035da"],
  // 11 second muted Emma sample for the landing page (components/HeroClip.tsx); if it is missing the poster stays
  ["hero.mp4", "67c37952-9d2a-47b0-b38a-6f5339d46999", "9cd64a0bb727d66b4f7a1b5b0a380fb4ce51499ec439e95445e1f944f8758a6e"],
];
const DIR = "public/video/3d";
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

fs.mkdirSync(DIR, { recursive: true });
let ok = 0;
for (const [file, id, want] of CLIPS) {
  const dest = `${DIR}/${file}`;
  if (fs.existsSync(dest) && sha(fs.readFileSync(dest)) === want) {
    ok++;
    continue;
  }
  try {
    const res = await fetch(`${BASE}/${id}.mp4`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (sha(buf) !== want) throw new Error("checksum mismatch");
    fs.writeFileSync(dest, buf);
    ok++;
  } catch (e) {
    console.warn(`fetch-clips: ${file} not downloaded (${e.message}); the video will use its still picture`);
  }
}
console.log(`fetch-clips: ${ok}/${CLIPS.length} clips ready`);
