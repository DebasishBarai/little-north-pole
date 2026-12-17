"use client";
import { useEffect, useRef, useState } from "react";
import { Crop, cropRect, cropToJpeg, decodeFile, defaultCrop } from "@/lib/photo";

type Props = {
  name: string;
  url: string | null; // object URL of the current photo, for the thumbnail
  onChange: (photo: Blob | null) => void;
  compact?: boolean;
};

const BOX = 260;

// Optional photo of one child: pick (camera or library), drag and zoom to frame the face, done.
export default function PhotoPicker({ name, url, onChange, compact = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState<Crop>({ zoom: 1, x: 0.5, y: 0.5 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      const bmp = await decodeFile(file);
      setImg(bmp);
      setCrop(defaultCrop(bmp.width, bmp.height));
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't open that photo.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function use() {
    if (!img) return;
    setBusy(true);
    try {
      onChange(await cropToJpeg(img, crop));
      img.close();
      setImg(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't prepare that photo.");
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    img?.close();
    setImg(null);
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => pick(e.target.files?.[0])}
    />
  );
  const choose = () => inputRef.current?.click();

  if (img) {
    return (
      <div className="rounded-sm border-2 border-ink bg-snow p-4">
        {input}
        <div className="label text-pine-2">Frame {name}&apos;s face</div>
        <p className="mt-1 text-[15px] text-ink/60">Drag the photo to move it. Use the slider to zoom in.</p>
        <CropBox img={img} crop={crop} setCrop={setCrop} />
        <label className="mt-3 flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.12em] text-ink/60" style={{ maxWidth: BOX }}>
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={crop.zoom}
            onChange={(e) => setCrop((c) => ({ ...c, zoom: Number(e.target.value) }))}
            className="flex-1 accent-[var(--color-berry)]"
          />
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <button type="button" disabled={busy} onClick={use} className="rounded-sm bg-berry px-5 py-2.5 font-mono text-sm font-bold uppercase tracking-[0.12em] text-snow disabled:opacity-60">
            Use this photo
          </button>
          <button type="button" onClick={cancel} className="font-mono text-sm font-bold text-ink/60 underline underline-offset-4">
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (url) {
    return (
      <div className="flex items-center gap-4">
        {input}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={`Photo of ${name}`} className="h-20 w-20 rotate-[-3deg] border-4 border-b-[14px] border-white object-cover shadow-[3px_4px_0_rgba(0,0,0,.18)]" />
        <div>
          <div className="text-[15px] text-ink/70">{compact ? `${name}'s photo` : `Santa will add this photo of ${name} to the video and the letter.`}</div>
          <div className="mt-1.5 flex gap-4 font-mono text-sm font-bold">
            <button type="button" onClick={choose} className="text-berry underline underline-offset-4">
              Change
            </button>
            <button type="button" onClick={() => onChange(null)} className="text-ink/55 underline underline-offset-4">
              Remove
            </button>
          </div>
          {error && <p role="alert" className="mt-1 text-[14px] text-berry">{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <div>
      {input}
      <button
        type="button"
        onClick={choose}
        disabled={busy}
        className="flex w-full items-center gap-4 rounded-sm border-2 border-dashed border-ink/30 px-4 py-3 text-left transition hover:border-berry disabled:opacity-60"
      >
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-berry/10 text-berry">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </span>
        <span>
          <span className="block font-mono text-sm font-bold uppercase tracking-[0.12em] text-berry">{busy ? "Opening photo..." : `Add a photo of ${name}`}</span>
          <span className="block text-[15px] text-ink/60">
            {compact ? "Optional. Shows up in the video and on the letter." : "Optional. Santa pins it to the elf report in the video and to the letter."}
          </span>
        </span>
      </button>
      {error && <p role="alert" className="mt-2 text-[14px] text-berry">{error}</p>}
    </div>
  );
}

function CropBox({ img, crop, setCrop }: { img: ImageBitmap; crop: Crop; setCrop: React.Dispatch<React.SetStateAction<Crop>> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = BOX * dpr;
    const ctx = canvas.getContext("2d")!;
    const { sx, sy, side } = cropRect(img.width, img.height, crop);
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, canvas.width, canvas.height);
  }, [img, crop]);

  const move = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    setCrop((c) => {
      const { side } = cropRect(img.width, img.height, c);
      const scale = side / BOX; // source px per screen px
      const freeX = img.width - side, freeY = img.height - side;
      const clamp = (v: number) => Math.min(1, Math.max(0, v));
      return { ...c, x: freeX > 0 ? clamp(c.x - (dx * scale) / freeX) : 0.5, y: freeY > 0 ? clamp(c.y - (dy * scale) / freeY) : 0.5 };
    });
  };

  return (
    <canvas
      ref={ref}
      className="mt-3 cursor-grab touch-none rounded-sm border-2 border-ink/20 active:cursor-grabbing"
      style={{ width: BOX, height: BOX, maxWidth: "100%" }}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    />
  );
}
