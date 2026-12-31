"use client";

import Link from "next/link";
import { LogOutButton } from "../account";

/** The top strip of the manage page: no menu, three things only. */
export function OwnerBar() {
  return (
    <header className="abar no-print">
      <nav aria-label="Main">
        <Link href="/" className="brand">JPEG</Link>
        <Link href="/admin">People and teams</Link>
        <LogOutButton className="out" />
      </nav>
    </header>
  );
}
