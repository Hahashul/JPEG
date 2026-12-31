// Runs in the browser: makes the image small enough and sends it straight to storage.
import type { Result, UploadLink } from "@/backend/types.ts";

const bad = (message: string): Result<never> => ({ ok: false, code: "bad_image", message });

/** Puts the image in the place from a quote or startPhotoUpload. Give `fingerprint` to the submit action. */
export async function uploadImage(file: File, link: UploadLink): Promise<Result<{ fingerprint: string }>> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file);
  } catch {
    return bad("This browser cannot open this image. Use a JPEG, PNG or WebP image, or take a screenshot of it.");
  }
  const image = await shrink(picture, link);
  picture.close();
  if (!image) return bad("This image could not be made small enough. Try another one.");

  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", image);
  const response = await fetch(link.url, { method: "PUT", body }).catch(() => null);
  // "Already there" happens when the page was reloaded after the upload but before the end. That image counts.
  if (!response?.ok && !(response && /duplicate|already exists/i.test(await response.text())))
    return { ok: false, code: "failed", message: "The image did not arrive. Check your internet connection and try again." };
  return { ok: true, data: { fingerprint: Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") } };
}

/** Always a new JPEG, which also drops the place and camera details that phones hide in photos. */
async function shrink(picture: ImageBitmap, { maxBytes, maxSide }: UploadLink) {
  const canvas = document.createElement("canvas");
  let scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
  for (let round = 0; round < 4; round++, scale *= 0.75) {
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#fff"; // see-through parts would turn black
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.8, 0.65, 0.5]) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= maxBytes * 0.75) return blob; // 300 KB for a screenshot, well under the hard limit
    }
  }
  return null;
}
