import { sendEmails } from "./emails.ts";
import { removeFiles, type Bucket } from "./images.ts";
import { call } from "./supabase.ts";

/** Hourly: waiting emails, then uploads that nobody submitted within 24 hours. */
export async function hourlyJob() {
  const results = await Promise.allSettled([sendEmails(), cleanUp()]);
  for (const r of results) if (r.status === "rejected") console.error("hourly job:", r.reason);
}
async function cleanUp() {
  const old = await call<{ bucket: Bucket; path: string }[]>("cleanup");
  for (const [bucket, files] of Map.groupBy(old, (f) => f.bucket)) {
    const paths = files.map((f) => f.path);
    await removeFiles(bucket, paths);
    await call("uploads_removed", { paths });
  }
}
