// Removes top-level code of the given modules that nothing in the app uses (the web's API files
// also hold the admin, customer and delivery calls). Run after port.mjs.
//   node scripts/port/prune.mjs src/services/api/index.js ...
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.resolve(APP, "../Frontend/package.json"));
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const MagicString = require("magic-string").default || require("magic-string");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []));
const read = (f) => fs.readFileSync(f, "utf8");
const ast = (code) => parse(code, { sourceType: "module", plugins: ["jsx"] });
const SRC = path.join(APP, "src");
const resolve = (from, spec) => {
  const base = spec.startsWith("@/") ? path.join(SRC, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  return base && [base, `${base}.js`, `${base}/index.js`].find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
};
for (const arg of process.argv.slice(2)) {
  const target = path.resolve(APP, arg);
  for (let again = true; again;) {
    again = false;
    const wanted = new Set();
    let all = false;
    for (const f of walk(SRC)) {
      if (f === target) continue;
      const code = read(f);
      if (!/from|import/.test(code)) continue;
      traverse(ast(code), {
        ImportDeclaration(p) {
          if (resolve(f, p.node.source.value) !== target) return;
          for (const s of p.node.specifiers) s.type === "ImportNamespaceSpecifier" ? (all = true) : wanted.add(s.type === "ImportDefaultSpecifier" ? "default" : s.imported.name);
        },
        ExportAllDeclaration(p) { if (resolve(f, p.node.source.value) === target) all = true; },
        ExportNamedDeclaration(p) { if (p.node.source && resolve(f, p.node.source.value) === target) for (const s of p.node.specifiers) wanted.add(s.local.name); },
        CallExpression(p) { if (p.node.callee.type === "Import" && resolve(f, p.node.arguments[0].value) === target) all = true; },
      });
    }
    if (all) { console.log("kept whole:", arg); break; }
    const code = read(target);
    const tree = ast(code);
    const s = new MagicString(code);
    const cut = (node) => { const from = Math.min(node.start, node.leadingComments?.[0]?.start ?? node.start); s.remove(from, node.end); again = true; };
    traverse(tree, {
      Program(p) {
        for (const st of p.get("body")) {
          const exported = st.isExportNamedDeclaration();
          if (st.isExportDefaultDeclaration() && !wanted.has("default")) { cut(st.node); continue; }
          if (st.isImportDeclaration()) {
            const used = st.node.specifiers.filter((x) => p.scope.getBinding(x.local.name)?.referenced);
            if (st.node.specifiers.length && !used.length) cut(st.node);
            continue;
          }
          const d = exported ? st.get("declaration") : st;
          const names = d.isVariableDeclaration?.() && d.node.declarations.every((x) => x.id.type === "Identifier") ? d.node.declarations.map((x) => x.id.name) : d.isFunctionDeclaration?.() || d.isClassDeclaration?.() ? [d.node.id.name] : null;
          if (!names) continue;
          const live = names.some((n) => (exported && wanted.has(n)) || p.scope.getBinding(n)?.referencePaths.some((r) => !r.findParent((q) => q.node === st.node) && !r.findParent((q) => q.isExportSpecifier())) || p.scope.getBinding(n)?.constantViolations.some((v) => !v.findParent((q) => q.node === st.node) && false));
          if (!live) cut(st.node);
        }
      },
    });
    if (again) fs.writeFileSync(target, s.toString().replace(/\n{3,}/g, "\n\n"));
  }
  console.log(arg, read(target).split("\n").length, "lines");
}
