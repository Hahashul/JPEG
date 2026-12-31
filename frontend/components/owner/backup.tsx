"use client";

import { useState } from "react";
import { exportBackup } from "@/backend/actions/super-admin";
import type { Backup, Result } from "@/backend/types";
import { saveFile, saveImages } from "../download";
import { ActionButton } from "../form";

export function BackupButtons() {
  const [progress, setProgress] = useState("");

  async function backup(allImages: boolean): Promise<Result<string>> {
    const result = await exportBackup({ allImages });
    if (!result.ok) return result;
    const { filename, content, images }: Backup = result.data;
    saveFile(filename, content);
    let count = 0;
    const failed = await saveImages(images, () => setProgress(`${++count} of ${images.length} images`));
    setProgress("");
    if (failed.length) return { ok: false, code: "failed", message: `The tables are saved, but ${failed.length} images did not download. Use "Save everything" to get them.` };
    return { ok: true, data: `Saved the tables and ${images.length} images.` };
  }

  return (
    <div className="stack">
      <p>Keep these files private. Your browser may ask to allow several downloads: choose Allow.</p>
      <ActionButton className="btn" action={() => backup(false)} busy={`Saving ${progress}`} done={(m) => m}>Save tables and new images</ActionButton>
      <ActionButton action={() => backup(true)} busy={`Saving ${progress}`} done={(m) => m} confirm="Download every image again? This uses a lot of the monthly download limit.">Save everything</ActionButton>
    </div>
  );
}
