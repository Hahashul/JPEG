import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getLanding } from "@/backend/actions/public";
import type { Result } from "@/backend/types";

/** One call for the page and its link preview. */
export const loadLanding = cache(getLanding);

/** For pages: the data, or the login page, "page not found" or the error page. */
export function need<T>(result: Result<T>): T {
  if (result.ok) return result.data;
  if (result.code === "not_logged_in") redirect("/login");
  if (result.code === "forbidden") notFound();
  throw new Error(result.message);
}
