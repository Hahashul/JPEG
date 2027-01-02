import type { Metadata } from "next";
import { TeamsView } from "@/frontend/components/admin/teams-view";
import { isOwner } from "@/backend/actions/super-admin";

export const metadata: Metadata = { title: "Teams" };

export default async function TeamsPage() {
  return <TeamsView owner={(await isOwner()).ok} />;
}
