// Ports web screen files (Frontend/src/**) to native source (mobile-vendor/src/**), keeping the
// folder layout and all logic. Markup becomes the native elements in src/dom; browser packages
// become their src/dom equivalents. Files whose first line is "// @native" are hand-finished and
// are never overwritten.
//   node scripts/port/port.mjs <list.json> [--force file ...]
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(here, "../..");
const WEB = path.resolve(APP, "../Frontend");
const SRC = path.join(WEB, "src");
const OUT = path.join(APP, "src");
const require = createRequire(path.join(WEB, "package.json"));
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const MagicString = require("magic-string").default || require("magic-string");

const ALIAS = { "@food/api": "services/api", "@food": "modules/Food", "@shared": "shared", "@core": "core", "@quickCommerce": "modules/quickCommerce", "@porter": "modules/porter", "@taxi": "modules/taxi", "@delivery": "modules/DeliveryV2", "@common": "modules/common", "@": "" };
const PACKAGES = {
  "lucide-react": "@/dom/lucide", "framer-motion": "@/dom/motion", "react-router-dom": "@/dom/router", sonner: "@/dom/toast", "react-hot-toast": "@/dom/toast",
  "react-dom": "@/dom/portal", recharts: "@/dom/charts", jspdf: "@/dom/pdf", "jspdf-autotable": "@/dom/pdf-table", "html2pdf.js": "@/dom/html2pdf", lenis: "@/dom/lenis",
  "@radix-ui/react-slot": "@/dom/slot", "react-easy-crop": "@/dom/cropper", "@mui/x-date-pickers/MobileTimePicker": "@/dom/time-picker", "@mui/x-date-pickers/LocalizationProvider": "@/dom/time-picker",
  "@mui/x-date-pickers/AdapterDateFns": "@/dom/time-picker", "browser-image-compression": "@/dom/compress", "@react-google-maps/api": "@/dom/maps", gsap: "@/dom/gsap",
};
const TAGS = {
  elements: { div: "Div", section: "Section", article: "Article", header: "Header", footer: "Footer", main: "Main", nav: "Nav", aside: "Aside", dl: "Dl", figure: "Figure", fieldset: "Fieldset", details: "Details", ul: "Ul", ol: "Ol", li: "Li", p: "P", dt: "Dt", dd: "Dd", legend: "Legend", summary: "Summary", pre: "Pre", h1: "H1", h2: "H2", h3: "H3", h4: "H4", h5: "H5", h6: "H6", span: "Span", strong: "Strong", b: "B", em: "Em", i: "I", small: "Small", code: "Code", sup: "Sup", u: "U", time: "Time", br: "Br", hr: "Hr", a: "A", button: "Button", label: "Label", blockquote: "Div", kbd: "Span", abbr: "Span" },
  forms: { form: "Form", input: "Input", textarea: "Textarea", select: "Select", option: "Option", optgroup: "Optgroup" },
  table: { table: "Table", thead: "Thead", tbody: "Tbody", tfoot: "Tfoot", tr: "Tr", th: "Th", td: "Td" },
  frame: { iframe: "Frame" },
  media: { img: "Img", video: "Video", source: "Source", svg: "SvgRoot", path: "SvgPath", circle: "SvgCircle", rect: "SvgRect", line: "SvgLine", polyline: "SvgPolyline", polygon: "SvgPolygon", ellipse: "SvgEllipse", g: "SvgG", text: "SvgText", defs: "SvgDefs", linearGradient: "SvgLinearGradient", radialGradient: "SvgRadialGradient", stop: "SvgStop", clipPath: "SvgClipPath" },
};
const DROP = new Set(["style", "script", "title", "filter", "audio", "canvas", "picture", "link", "meta"]);
const tagOf = (name) => { for (const [mod, map] of Object.entries(TAGS)) if (map[name]) return [mod, map[name]]; return null; };
const GLOBALS = { window: "window", document: "document", localStorage: "localStorage", sessionStorage: "sessionStorage", navigator: "navigator", CustomEvent: "CustomEvent", Event: "Event", Audio: "Audio", alert: "alert", FileReader: "FileReader", File: "File", Blob: "Blob", Image: "Image", Notification: "Notification", location: ["window", "window.location"], getComputedStyle: "getComputedStyle", IntersectionObserver: "IntersectionObserver", ResizeObserver: "ResizeObserver", MutationObserver: "MutationObserver" };

// Same order as Vite: a .js next to a .jsx is the one the web runs.
const EXT = ["", ".js", ".ts", ".jsx", ".tsx", "/index.jsx", "/index.js", "/index.ts", "/index.tsx"];
const onDisk = (base) => EXT.map((e) => base + e).find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
function resolveImport(from, spec) {
  const s = spec.split("?")[0];
  if (s.startsWith(".")) return onDisk(path.resolve(path.dirname(from), s)) || null;
  const key = Object.keys(ALIAS).sort((a, b) => b.length - a.length).find((k) => s === k || s.startsWith(`${k}/`));
  return key ? onDisk(path.join(SRC, ALIAS[key], s.slice(key.length))) || null : undefined;
}
export const outPath = (file) => path.relative(SRC, file).replace(/\.(jsx|tsx?|mjs)$/, ".js");
const specOf = (from, target) => {
  const code = /\.[jt]sx?$/.test(target);
  let rel = outPath(target);
  if (code) rel = rel.replace(/(\/index)?\.js$/, "");
  return `@/${rel}`;
};

// Desktop and pointer-only variants never apply on a phone.
const DEAD = /(?:^|(?<=\s))(?:[\w[\]&>*.()=-]+:)*!?(?:sm|md|lg|xl|2xl|3xl|hover|group-hover(?:\/\w+)?|peer-hover|dark|focus-visible|print|aria-[\w-]+|data-\[[^\]]*\]|motion-safe|motion-reduce|supports-\S+?|selection|file|min-\[[^\]]+\]):\S+/g;
const CLASSY = /(?:^|\s)(?:sm|md|lg|xl|2xl|hover|group-hover|dark|focus-visible|active|disabled):[\w[!-]/;
const clean = (text) => text.replace(DEAD, "").replace(/[ \t]{2,}/g, " ");

export function port(file) {
  const code = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const ts = /\.tsx?$/.test(file);
  const ast = parse(code, { sourceType: "module", plugins: ["jsx", ...(ts ? ["typescript"] : [])], errorRecovery: true });
  const s = new MagicString(code);
  const need = new Map(); // module -> Map(imported -> local)
  const notes = [];
  const use = (mod, name) => { (need.get(mod) || need.set(mod, new Set()).get(mod)).add(name); };
  const line = (n) => n.loc.start.line;
  const declared = new Set();
  traverse(ast, { Program(p) { Object.keys(p.scope.bindings).forEach((b) => declared.add(b)); p.stop(); } });
  // A screen may already use a name such as Input or Label: import ours under another one.
  const local = (name) => (declared.has(name) ? `El${name}` : name);
  const asyncDone = new Set();
  const makeAsync = (p) => {
    const fn = p.getFunctionParent();
    if (!fn) return;
    if (fn.node.async || asyncDone.has(fn.node)) return;
    asyncDone.add(fn.node);
    if (fn.isObjectMethod() || fn.isClassMethod()) s.appendLeft(fn.node.key.start, "async ");
    else s.appendLeft(fn.node.start, "async ");
  };
  const removed = [];
  const gone = (n) => removed.some(([a, b]) => n.start >= a && n.end <= b);
  const remove = (a, b) => { if (!removed.some(([x, y]) => a >= x && b <= y)) { s.remove(a, b); removed.push([a, b]); } };

  traverse(ast, {
    enter(p) {
      const n = p.node;
      if (gone(n)) { p.skip(); return; }
      if (!ts) return;
      if (/^TS(InterfaceDeclaration|TypeAliasDeclaration)$/.test(n.type)) { remove(n.start, n.end); p.skip(); } else if (n.type === "TSTypeAnnotation") { remove(code[n.start - 1] === "?" ? n.start - 1 : n.start, n.end); p.skip(); } else if (/^TSType(ParameterInstantiation|ParameterDeclaration)$/.test(n.type)) { remove(n.start, n.end); p.skip(); } else if (n.type === "TSAsExpression" || n.type === "TSSatisfiesExpression" || n.type === "TSNonNullExpression") remove(n.expression.end, n.end);
    },
    "ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration"(p) {
      const n = p.node;
      if (!n.source) return;
      if (n.importKind === "type" || /\.css$/.test(n.source.value)) { remove(n.start, n.end); return; }
      if (ts) for (const sp of n.specifiers) if (sp.importKind === "type") { let end = sp.end; while (/[\s,]/.test(code[end]) && code[end] !== "}") end++; remove(sp.start, end); }
      rewrite(n.source);
      p.skip();
    },
    CallExpression(p) {
      const { callee, arguments: args } = p.node;
      if (callee.type === "Import" && args[0]?.type === "StringLiteral") { rewrite(args[0]); return; }
      const name = callee.type === "Identifier" && !p.scope.hasBinding(callee.name) ? callee.name
        : callee.type === "MemberExpression" && callee.object.name === "window" && !p.scope.hasBinding("window") ? callee.property.name : null;
      if (name === "confirm" || name === "prompt") {
        use("browser", `${name}Async`);
        s.overwrite(callee.start, callee.end, `${name}Async`);
        s.appendLeft(p.node.start, "(await ");
        s.appendRight(p.node.end, ")");
        makeAsync(p);
        notes.push(`${line(p.node)}: ${name} is awaited now`);
      }
      if (callee.type === "MemberExpression" && callee.object.name === "URL" && /ObjectURL$/.test(callee.property.name || "")) {
        const fn = callee.property.name === "createObjectURL" ? "objectUrl" : "revokeUrl";
        use("browser", fn);
        s.overwrite(callee.start, callee.end, fn);
      }
      if (callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression") scrollCall(p, callee, args);
    },
    OptionalCallExpression(p) { scrollCall(p, p.node.callee, p.node.arguments); },
    MemberExpression(p) {
      const n = p.node;
      if (n.object.type === "MemberExpression" && n.object.object.type === "MetaProperty") {
        use("env", "env");
        s.overwrite(n.start, n.object.end, "env");
        p.skip();
      } else if (n.object.type === "MetaProperty") { use("env", "env"); s.overwrite(n.start, n.end, "env"); p.skip(); }
    },
    Identifier(p) {
      const n = p.node;
      const g = Object.prototype.hasOwnProperty.call(GLOBALS, n.name) && GLOBALS[n.name];
      if (!g || !p.isReferencedIdentifier() || p.scope.hasBinding(n.name)) return;
      if (Array.isArray(g)) { use("browser", g[0]); s.overwrite(n.start, n.end, g[1]); } else use("browser", g);
    },
    JSXElement(p) {
      const { name } = p.node.openingElement;
      if (name.type !== "JSXIdentifier" || !/^[a-z]/.test(name.name)) return;
      if (DROP.has(name.name)) {
        if (!["style", "title", "filter", "meta", "link", "script"].includes(name.name)) notes.push(`${line(p.node)}: <${name.name}> dropped`);
        const inJsx = p.parentPath.isJSXElement() || p.parentPath.isJSXFragment();
        if (inJsx) remove(p.node.start, p.node.end);
        else { s.overwrite(p.node.start, p.node.end, "null"); removed.push([p.node.start, p.node.end]); }
        p.skip();
        return;
      }
      const t = tagOf(name.name);
      if (!t) { notes.push(`${line(p.node)}: unknown tag <${name.name}>`); return; }
      use(t[0], t[1]);
      s.overwrite(name.start, name.end, local(t[1]));
      const close = p.node.closingElement?.name;
      if (close) s.overwrite(close.start, close.end, local(t[1]));
    },
    StringLiteral(p) {
      const n = p.node;
      if (p.parentPath.isImportDeclaration() || !CLASSY.test(n.value)) return;
      const raw = code.slice(n.start + 1, n.end - 1);
      const next = clean(raw).trim();
      if (next !== raw) s.overwrite(n.start, n.end, code[n.start] + next + code[n.end - 1]);
    },
    TemplateElement(p) {
      const n = p.node;
      if (n.start === n.end || !CLASSY.test(n.value.raw)) return;
      const next = clean(n.value.raw);
      if (next !== n.value.raw && next) s.overwrite(n.start, n.end, next);
    },
  });

  function scrollCall(p, callee, args) {
    if (callee.property?.name !== "scrollIntoView") return;
    use("browser", "scrollIntoView");
    const obj = code.slice(callee.object.start, callee.object.end);
    s.overwrite(p.node.start, p.node.end, `scrollIntoView(${obj}${args[0] ? `, ${code.slice(args[0].start, args[0].end)}` : ""})`);
    removed.push([p.node.start, p.node.end]);
    p.skip();
  }
  function rewrite(node) {
    const v = node.value;
    const icons = v.match(/^react-icons\/(\w+)$/);
    const target = icons ? "@/dom/react-icons" : PACKAGES[v];
    if (target) { s.overwrite(node.start, node.end, JSON.stringify(target)); return; }
    if (v.startsWith("firebase/") || v.startsWith("@radix-ui") || v === "react-day-picker") { notes.push(`${line(node)}: ${v} needs a native file`); return; }
    const found = resolveImport(file, v);
    if (found === null) notes.push(`${line(node)}: cannot find ${v}`);
    if (found) s.overwrite(node.start, node.end, JSON.stringify(specOf(file, found)));
  }

  const lines = [...need].map(([mod, names]) => `import { ${[...names].sort().map((n) => (declared.has(n) ? `${n} as ${local(n)}` : n)).join(", ")} } from "@/dom/${mod}";`);
  let out = s.toString();
  if (lines.length) {
    // After any file comment, before the first import.
    const first = ast.program.body.find((n) => n.type === "ImportDeclaration");
    if (first && !out.startsWith("'use") && !out.startsWith('"use')) {
      const at = out.search(/^import\b/m);
      out = at >= 0 ? `${out.slice(0, at)}${lines.join("\n")}\n${out.slice(at)}` : `${lines.join("\n")}\n${out}`;
    } else out = `${lines.join("\n")}\n${out}`;
  }
  return { out: out.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n"), notes, ast };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const list = args.filter((a) => a !== "--force").flatMap((a) => (a.endsWith(".json") ? JSON.parse(fs.readFileSync(a, "utf8")) : [a]));
  let n = 0;
  for (const rel of list) {
    const file = path.join(SRC, rel);
    const to = path.join(OUT, outPath(file));
    if (!/\.[jt]sx?$/.test(rel)) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(file, to); continue; }
    if (!force && fs.existsSync(to) && fs.readFileSync(to, "utf8").startsWith("// @native")) continue;
    const { out, notes } = port(file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, out);
    n++;
    for (const note of notes) console.log(`${rel}:${note}`);
  }
  console.log(`${n} files written`);
}
