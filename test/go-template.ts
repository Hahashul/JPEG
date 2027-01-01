// Renders the small part of Go templates that the email files use, so the tests and the pictures show what Supabase will send.
// Supported: {{ .a.b }}, if / else if / else / end, range, and the conditions  .a.b,  or .a .b,  and .a .b  and  eq (printf "%v" .a.b) "text".
type Node = { text: string } | { out: string } | { cond: [string, Node[]][]; other: Node[] } | { range: string; body: Node[] };

function parse(source: string): Node[] {
  const parts = source.split(/\{\{\s*([\s\S]*?)\s*\}\}/g); // text, tag, text, tag ...
  let i = 0;
  const block = (): { nodes: Node[]; stop?: string } => {
    const nodes: Node[] = [];
    while (i < parts.length) {
      const piece = parts[i++];
      if (i % 2 === 1) { // odd index just passed: it was text
        if (piece) nodes.push({ text: piece });
        continue;
      }
      if (piece === "end" || piece === "else" || piece.startsWith("else if ")) return { nodes, stop: piece };
      if (piece.startsWith("range ")) {
        const inner = block();
        if (inner.stop !== "end") throw new Error("range without end");
        nodes.push({ range: piece.slice(6), body: inner.nodes });
      } else if (piece.startsWith("if ")) {
        const cond: [string, Node[]][] = [];
        let other: Node[] = [];
        let test = piece.slice(3);
        for (;;) {
          const inner = block();
          if (inner.stop === undefined) throw new Error("if without end");
          if (inner.stop === "else") {
            cond.push([test, inner.nodes]);
            const last = block();
            if (last.stop !== "end") throw new Error("else without end");
            other = last.nodes;
            break;
          }
          cond.push([test, inner.nodes]);
          if (inner.stop === "end") break;
          test = inner.stop.slice(8);
        }
        nodes.push({ cond, other });
      } else {
        nodes.push({ out: piece });
      }
    }
    return { nodes };
  };
  return block().nodes;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const look = (path: string, dot: unknown, root: unknown) =>
  path === "." ? dot : path.slice(1).split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | null | undefined)?.[k], path.startsWith(".Data") || path.startsWith(".Email") || path.startsWith(".SiteURL") || path.startsWith(".TokenHash") ? root : dot);
const truthy = (v: unknown) => !(v == null || v === "" || v === false || (Array.isArray(v) && v.length === 0));

function test(expr: string, dot: unknown, root: unknown) {
  const eq = expr.match(/^eq \(printf "%v" (\.[\w.]+)\) "([^"]*)"$/);
  if (eq) {
    const v = look(eq[1], dot, root);
    return (v == null ? "<nil>" : String(v)) === eq[2];
  }
  const two = expr.match(/^(or|and) (\.[\w.]+) (\.[\w.]+)$/);
  if (two) return [two[2], two[3]][two[1] === "or" ? "some" : "every"]((p) => truthy(look(p, dot, root)));
  if (/^\.[\w.]+$/.test(expr)) return truthy(look(expr, dot, root));
  throw new Error(`condition not supported: ${expr}`);
}

function run(nodes: Node[], dot: unknown, root: unknown): string {
  return nodes.map((n) => {
    if ("text" in n) return n.text;
    if ("out" in n) {
      const v = look(n.out, dot, root);
      return v == null ? "<no value>" : escapeHtml(String(v));
    }
    if ("range" in n) return ((look(n.range, dot, root) as unknown[]) ?? []).map((item) => run(n.body, item, root)).join("");
    const hit = n.cond.find(([expr]) => test(expr, dot, root));
    return run(hit ? hit[1] : n.other, dot, root);
  }).join("");
}

export function renderTemplate(source: string, vars: { Data: Record<string, unknown>; Email: string; SiteURL: string; TokenHash: string }) {
  return run(parse(source), vars, vars).replace(/^<!--[\s\S]*?-->\n?/, ""); // the first comment is a note for the owner
}
