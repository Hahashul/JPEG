import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { hourlyJob } from "@/backend/server/job";
import { sha256 } from "@/backend/server/run";

export const maxDuration = 60;

/** Supabase's scheduler calls this every hour. It answers at once, because the scheduler does not wait long. */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(Buffer.from(sha256(given)), Buffer.from(sha256(`Bearer ${secret}`)))) return new Response(null, { status: 404 });
  after(hourlyJob);
  return new Response(null, { status: 202 });
}
