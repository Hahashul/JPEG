import Link from "next/link";

export const pageNumber = (value: string | string[] | undefined) => Math.max(1, Math.floor(Number(value)) || 1);

/** Links to the other pages of a long list. */
export function Pages({ list, href }: { list: { total: number; page: number; pageSize: number }; href: (page: number) => string }) {
  const last = Math.max(1, Math.ceil(list.total / list.pageSize));
  if (last === 1 && list.page === 1) return null;
  return (
    <nav className="pages" aria-label="Pages">
      {list.page > 1 && <Link className="btn-plain" href={href(list.page - 1)}>Previous</Link>}
      <span>Page {list.page} of {last}</span>
      {list.page < last && <Link className="btn-plain" href={href(list.page + 1)}>Next</Link>}
    </nav>
  );
}
