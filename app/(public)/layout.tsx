import Link from "next/link";
import { Bar } from "@/frontend/components/ui";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Bar>
        <Link href="/register">Register</Link>
        {/* Opens the login page for people who are logged out. */}
        <Link href="/dashboard" prefetch={false}>Log in</Link>
      </Bar>
      {children}
      <footer className="page"><p className="muted"><Link href="/privacy">Privacy note</Link></p></footer>
    </>
  );
}
