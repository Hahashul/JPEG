import { notFound } from "next/navigation";
import { isOwner } from "@/backend/actions/super-admin";
import { Shell } from "@/frontend/components/admin/nav";
import "../(landing)/colours.css";
import "../admin/admin.css";
import "./owner.css";

const FONTS = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap";

// No title, loading or error screen of its own: for everyone else these addresses must look like any wrong address.
export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  if (!(await isOwner()).ok) notFound();
  return (
    <div className="ad">
      <link rel="stylesheet" href={FONTS} />
      <Shell area="owner" />
      {children}
    </div>
  );
}
