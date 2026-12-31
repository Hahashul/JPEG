// Excel runs a cell that starts with one of these as a formula. A quote in front makes it text.
const cell = (v: unknown) => `"${String(v ?? "").replace(/^[\s]*[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;
/** The first character tells Excel that this is UTF-8. */
export const csv = (rows: unknown[][]) => "\uFEFF" + rows.map((r) => r.map(cell).join(",") + "\r\n").join("");
