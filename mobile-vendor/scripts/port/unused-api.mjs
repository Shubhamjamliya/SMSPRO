// Removes ported API exports and methods that no partner screen calls (the web file also serves
// the customer, delivery and admin apps). Usage: node scripts/port/unused-api.mjs [--write]
import { parse } from "@babel/parser";
import fs from "fs";
import path from "path";

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []));
const files = walk("src");
const targets = files.filter((f) => /services\/(api\/index|[^/]*(Service|Api))\.js$/.test(f));
const write = process.argv.includes("--write");
const read = (f) => fs.readFileSync(f, "utf8");
const words = (text) => { const m = new Map(); for (const w of text.match(/[A-Za-z_$][\w$]*/g) || []) m.set(w, (m.get(w) || 0) + 1); return m; };

let removed = 0;
for (let again = true; again;) {
  again = false;
  const total = new Map();
  for (const f of files) for (const [w, n] of words(read(f))) total.set(w, (total.get(w) || 0) + n);
  for (const file of targets) {
    const text = read(file);
    const ast = parse(text, { sourceType: "module", plugins: ["jsx"] });
    const cuts = [];
    const outside = (name, node) => (total.get(name) || 0) - (words(text.slice(node.start, node.end)).get(name) || 0);
    for (const node of ast.program.body) {
      const d = node.type === "ExportNamedDeclaration" ? node.declaration : node.type === "VariableDeclaration" || node.type === "FunctionDeclaration" ? node : null;
      if (!d) continue;
      const name = d.type === "VariableDeclaration" ? (d.declarations.length === 1 && d.declarations[0].id.name) : d.id?.name;
      if (name && outside(name, node) === 0) { cuts.push([node.leadingComments?.[0]?.start ?? node.start, node.end]); continue; }
      const init = d.type === "VariableDeclaration" && d.declarations[0].init;
      if (init?.type !== "ObjectExpression" || init.properties.length < 2) continue;
      for (const p of init.properties) {
        const fn = p.type === "ObjectMethod" || /Function/.test(p.value?.type || "");
        if (!fn || p.computed || outside(p.key.name, p) > 0) continue;
        const tail = text.slice(p.end).match(/^\s*,/)?.[0].length || 0;
        cuts.push([p.leadingComments?.[0]?.start ?? p.start, p.end + tail]);
      }
    }
    if (!cuts.length) continue;
    removed += cuts.length;
    console.log(file, cuts.length);
    if (!write) continue;
    let out = text;
    for (const [a, b] of cuts.sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + out.slice(b);
    fs.writeFileSync(file, out.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n"));
    again = true;
  }
}
console.log(`${removed} unused API members ${write ? "removed" : "found"}`);
