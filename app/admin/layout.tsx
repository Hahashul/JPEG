import { isOwner } from "@/backend/actions/super-admin";
import { AdminBar } from "@/frontend/components/admin/nav";
import "../(landing)/colours.css";
import "./admin.css";

const FONTS = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@700;900&family=Rubik:wght@900&display=swap";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const owner = (await isOwner()).ok;
  return (
    <div className="ad">
      <link rel="stylesheet" href={FONTS} />
      <AdminBar owner={owner} />
      {children}
    </div>
  );
}
