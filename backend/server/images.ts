import type { GalleryPhoto, UploadLink } from "../types.ts";
import { Refused } from "./refused.ts";
import { sha256 } from "./run.ts";
import { call, supabase } from "./supabase.ts";

export const KB = 1024;
const LIMITS = { screenshots: { maxBytes: 400 * KB, maxSide: 1600 }, photos: { maxBytes: 1024 * KB, maxSide: 2560 }, qr: { maxBytes: 400 * KB, maxSide: 0 } };
export type Bucket = keyof typeof LIMITS;
/** The small copy of a photo for the public gallery, made in the admin's browser. */
export const COPY = { maxBytes: 100 * KB, maxSide: 800 };

const files = (bucket: Bucket) => supabase().storage.from(bucket);

/** A place for one image. A second upload to it is refused. */
export async function uploadLink(bucket: Bucket, path: string, limits = LIMITS[bucket]): Promise<UploadLink> {
  const { data, error } = await files(bucket).createSignedUploadUrl(path);
  if (error) throw error;
  return { url: data.signedUrl, ...limits };
}

/** Links for people who passed a check. A missing file has no link. */
export async function links(bucket: Bucket, paths: string[], seconds = 300) {
  const found = new Map<string, string>();
  for (let i = 0; i < paths.length; i += 500) {
    const { data, error } = await files(bucket).createSignedUrls(paths.slice(i, i + 500), seconds);
    if (error) throw error;
    for (const { path, signedUrl, error } of data) if (path && signedUrl && !error) found.set(path, signedUrl);
  }
  return found;
}
export const soon = (seconds = 300) => new Date(Date.now() + seconds * 1000).toISOString();

/** The real type, from the first bytes. */
export function imageType(b: Uint8Array) {
  const text = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function removeFiles(bucket: Bucket, paths: string[]) {
  const { error } = await files(bucket).remove(paths);
  if (error) throw error;
}

/** Checks an uploaded image and returns its fingerprint. A bad one is removed, so the same place can be used again. */
export async function checkUpload(bucket: Bucket, path: string, limits = LIMITS[bucket]) {
  const { data, error } = await files(bucket).download(path);
  if (error) {
    // "Not there" is for the user to repair, a storage failure is not. Supabase says 400 or 404 for a missing file.
    if ("status" in error && (error.status === 400 || error.status === 404)) throw new Refused("bad_image");
    throw error;
  }
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (bytes.length > limits.maxBytes || !imageType(bytes)) {
    await removeFiles(bucket, [path]);
    throw new Refused("bad_image");
  }
  return sha256(bytes);
}

/** For the QR images, which come through the server. */
export async function saveImage(bucket: Bucket, path: string, file: unknown) {
  if (!(file instanceof Blob)) throw new Refused("bad_image", "Choose an image first.", "file");
  if (file.size > LIMITS[bucket].maxBytes) throw new Refused("bad_image", "Use an image of at most 400 KB.", "file");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType) throw new Refused("bad_image", "Use a JPEG, PNG or WebP image.", "file");
  const { error } = await files(bucket).upload(path, bytes, { contentType });
  if (error) throw error;
}

// The same links for everyone for 5 minutes, valid for 10, so a busy page does not repeat the work and a photo taken down is gone soon.
// The gallery shows small copies of 100 KB at most, never the full photos.
// shortcut: kept in this server's memory, so each server instance asks every 5 minutes; upgrade to a CDN cache if the traffic grows.
let gallery: { until: number; photos: GalleryPhoto[] } | undefined;
export const forgetGallery = () => { gallery = undefined; };
export async function galleryPhotos() {
  if (gallery && gallery.until > Date.now()) return gallery.photos;
  const rows = await call<{ name: string; path: string }[]>("gallery");
  const urls = await links("photos", rows.map((r) => r.path), 600);
  const photos = rows.filter((r) => urls.has(r.path)).map((r) => ({ name: r.name, url: urls.get(r.path)! }));
  gallery = { until: Date.now() + 5 * 60_000, photos };
  return photos;
}
