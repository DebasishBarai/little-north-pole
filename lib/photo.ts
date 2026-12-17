// Optional child photo. Browser only.
//
// The photo never goes to a database or file storage. It is cropped and shrunk on the parent's
// device, kept in this browser's IndexedDB so the order page remembers it, drawn into the video
// right here in the browser, and sent along only with the request that builds the PDF, which
// embeds it in memory and keeps nothing.

export const PHOTO_SIZE = 640; // square output, px. Plenty for the video and a 1.5 inch print.
export const PHOTO_MAX_FILE = 25 * 1024 * 1024; // what we accept from the picker, before shrinking
const JPEG_QUALITY = 0.86;
const KEEP_DAYS = 60;

export type Crop = { zoom: number; x: number; y: number }; // x, y: 0..1 pan within the free space

// Portrait shots usually have the face in the upper part, so start a little above center.
export const defaultCrop = (w: number, h: number): Crop => ({ zoom: 1, x: 0.5, y: h > w * 1.1 ? 0.3 : 0.5 });

const MAX_SOURCE = 2048; // longest side kept for framing; 3x zoom still leaves 640+ px

// Decodes through an <img>, which every current browser draws upright using the photo's EXIF
// rotation (createImageBitmap on a raw file doesn't do that everywhere, notably older Safari),
// and shrinks big phone photos right away so framing stays smooth on a phone.
export async function decodeFile(file: File): Promise<ImageBitmap> {
  if (file.size > PHOTO_MAX_FILE) throw new Error("That photo is very large. Please pick one under 25 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error("empty");
    const k = Math.min(1, MAX_SOURCE / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await createImageBitmap(canvas);
  } catch {
    throw new Error("We couldn't open that photo. Please choose a JPG or PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The source rectangle a crop takes from a w x h image (always square).
export function cropRect(w: number, h: number, c: Crop) {
  const side = Math.min(w, h) / Math.max(1, c.zoom);
  return { sx: (w - side) * c.x, sy: (h - side) * c.y, side };
}

export async function cropToJpeg(img: ImageBitmap, c: Crop): Promise<Blob> {
  const { sx, sy, side } = cropRect(img.width, img.height, c);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background, not black
  ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", JPEG_QUALITY));
  if (!blob) throw new Error("We couldn't prepare that photo. Please try another one.");
  return blob;
}

export const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

// ---------- local storage (IndexedDB, this browser only) ----------

const DB = "lnp";
const STORE = "photos";
type Row = { blob: Blob; at: number };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}

const key = (order: string, i: number) => `${order}:${i}`;

export async function savePhoto(order: string, i: number, blob: Blob) {
  try {
    await tx("readwrite", (s) => s.put({ blob, at: Date.now() } satisfies Row, key(order, i)));
  } catch (e) {
    // Private browsing can refuse storage. The photo still works until the page is closed.
    console.warn("Could not keep the photo in this browser", e);
  }
}

export async function loadPhoto(order: string, i: number): Promise<Blob | null> {
  try {
    const row = (await tx("readonly", (s) => s.get(key(order, i)))) as Row | undefined;
    return row?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deletePhoto(order: string, i: number) {
  try {
    await tx("readwrite", (s) => s.delete(key(order, i)));
  } catch {}
}

// Photos are only needed while the family makes and downloads their video and PDF.
// Anything older than KEEP_DAYS is cleared from this browser the next time an order page opens.
export async function pruneOldPhotos() {
  try {
    const cutoff = Date.now() - KEEP_DAYS * 864e5;
    await tx("readwrite", (s) => {
      const req = s.openCursor();
      req.onsuccess = () => {
        const cur = req.result;
        if (!cur) return;
        if (((cur.value as Row).at ?? 0) < cutoff) cur.delete();
        cur.continue();
      };
    });
  } catch {}
}
