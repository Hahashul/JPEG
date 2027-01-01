"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { attempt } from "../form";
import { logOut } from "@/backend/actions/public";
import { clearStored } from "../stored";

const PAGES = [["/admin", "People"], ["/admin/teams", "Teams"], ["/admin/announcements", "Announcements"], ["/admin/photos", "Photos"], ["/admin/settings", "Settings"]];

/** The top strip. On a phone the pages sit behind a Menu button; on a computer they are all in one line. */
export function AdminBar({ owner = false }: { owner?: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!(e.target as Element).closest(".abar")) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <header className={`abar no-print${open ? " open" : ""}`}>
      <nav aria-label="Main">
        <Link href="/admin" className="brand">JPEG</Link>
        <button type="button" className="ph" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close" : "Menu"}<i /></button>
        <span className="items">
          {PAGES.map(([href, name]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={path === href ? "page" : undefined}>{name}</Link>)}
          {owner && <Link href="/owner" onClick={() => setOpen(false)}>Back to owner page</Link>}
          <button type="button" className="out" onClick={async () => {
            const result = await attempt(logOut);
            if (!result.ok) return setFailed(true);
            clearStored();
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load also drops everything kept in memory
            window.location.assign("/");
          }}>{failed ? "Log out: try again" : "Log out"}</button>
        </span>
      </nav>
    </header>
  );
}
