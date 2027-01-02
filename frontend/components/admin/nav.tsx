"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOutButton } from "../account";

const ICON = {
  people: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 3-7 8-7s8 2 8 7" /></>,
  teams: <><circle cx="8" cy="9" r="3.5" /><circle cx="17" cy="9" r="3" /><path d="M2 20c0-4 2-6 6-6s6 2 6 6M16 14c4 0 6 2 6 6" /></>,
  news: <path d="M3 10v5h4l9 5V5l-9 5zM20 10v5" />,
  photos: <><path d="M3 7h5l2-3h4l2 3h5v13H3z" /><circle cx="12" cy="13" r="4" /></>,
  settings: <><path d="M4 7h9M18 7h2M4 17h2M11 17h9" /><circle cx="15.5" cy="7" r="2.5" /><circle cx="8.5" cy="17" r="2.5" /></>,
  overview: <path d="M4 20V11M10 20V4M16 20v-7M21 20H2" />,
  money: <path d="M6 4h12M6 9h12M6 4h4c7 0 7 9 0 9H6l9 8" />,
  add: <><circle cx="10" cy="8" r="4" /><path d="M2 21c0-5 3-7 8-7M18 13v8M14 17h8" /></>,
  backup: <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />,
  out: <path d="M10 4H4v16h6M9 12h12M16 7l5 5-5 5" />,
  back: <path d="M15 5l-7 7 7 7M9 12h12" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
};
type Icon = keyof typeof ICON;
const Svg = ({ icon }: { icon: Icon }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{ICON[icon]}</svg>;

type Item = { href: string; label: string; icon: Icon };
const ADMIN: Item[] = [
  { href: "/admin", label: "People", icon: "people" }, { href: "/admin/teams", label: "Teams", icon: "teams" },
  { href: "/admin/announcements", label: "Announcements", icon: "news" }, { href: "/admin/photos", label: "Photos", icon: "photos" },
  { href: "/admin/settings", label: "Settings", icon: "settings" },
];
const OWNER: Item[] = [
  { href: "/owner", label: "Overview", icon: "overview" }, { href: "/owner/payments", label: "Payments", icon: "money" },
  { href: "/owner/teams", label: "Teams", icon: "teams" }, { href: "/owner/add-people", label: "Add people", icon: "add" },
  { href: "/owner/backup", label: "Backup", icon: "backup" },
];

/**
 * The side menu on a computer, the thumb bar on a phone. `area` is which set of pages this is;
 * only the owner is given `owner`, which adds the way back to the owner pages.
 */
export function Shell({ area, owner = false }: { area: "admin" | "owner"; owner?: boolean }) {
  const path = usePathname();
  // The sheet belongs to the page it was opened on, so moving to another page closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const sheet = openAt === path;
  const setSheet = (open: boolean) => setOpenAt(open ? path : null);
  useEffect(() => {
    if (!sheet) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenAt(null); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [sheet]);

  const items = area === "owner" ? OWNER : ADMIN;
  const exit: Item | null = area === "owner" ? { href: "/admin", label: "People and teams", icon: "people" } : owner ? { href: "/owner", label: "Back to owner page", icon: "back" } : null;
  const on = (href: string) => (href === "/admin" || href === "/owner" ? path === href : path.startsWith(href)) ? "page" : undefined;
  // A phone has room for three pages and More (the owner's five fit in the bar itself).
  const bar = area === "owner" ? items : [items[0], items[1], items[3]];
  const rest = area === "owner" ? [] : [items[2], items[4]];
  const link = (i: Item, extra?: () => void) => <Link key={i.href} href={i.href} aria-current={on(i.href)} onClick={extra}><Svg icon={i.icon} />{i.label}</Link>;

  return (
    <>
      <nav className="side no-print" aria-label="Main">
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed small logo */}
        <img src="/landing/jpeg-logo-720.webp" alt="JPEG by PHOVIC" />
        {items.map((i) => link(i))}
        <span className="end" />
        {exit && <Link href={exit.href}><Svg icon={exit.icon} />{exit.label}</Link>}
        <LogOutButton className="lo"><Svg icon="out" />Log out</LogOutButton>
      </nav>
      <header className="top no-print">
        <Link className="brand" href={area === "owner" ? "/owner" : "/admin"}>JPEG</Link>
        {area === "owner" && <><Link href="/admin">People and teams</Link><LogOutButton>Log out</LogOutButton></>}
      </header>
      <nav className="bot no-print" aria-label="Main">
        {bar.map((i) => link(i))}
        {rest.length > 0 && <button type="button" aria-expanded={sheet} aria-current={sheet ? "page" : undefined} onClick={() => setSheet(!sheet)}><Svg icon="more" />More</button>}
      </nav>
      {sheet && (
        <div className="morebg no-print" onPointerDown={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
          <div className="sheetm">
            {rest.map((i) => link(i, () => setSheet(false)))}
            {exit && link(exit, () => setSheet(false))}
            <LogOutButton className="lo"><Svg icon="out" />Log out</LogOutButton>
          </div>
        </div>
      )}
    </>
  );
}
