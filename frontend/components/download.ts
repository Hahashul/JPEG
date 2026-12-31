"use client";

export function saveFile(filename: string, content: string | Blob) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content]));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.replaceAll("/", "-");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** One after another. Gives back the ones that did not work. */
export async function saveImages<T extends { filename: string; url: string }>(images: T[], onEach: () => void) {
  const failed: T[] = [];
  for (const image of images) {
    try {
      const response = await fetch(image.url);
      if (!response.ok) throw new Error();
      saveFile(image.filename, await response.blob());
    } catch {
      failed.push(image);
    }
    onEach();
  }
  return failed;
}
