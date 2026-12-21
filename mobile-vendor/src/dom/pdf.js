// jsPDF's calls collected as HTML and printed to a PDF file, then opened in the share sheet.
import * as Print from "expo-print";
import { shareFile } from "./browser";
import { File, Paths } from "expo-file-system";

export const escapeHtml = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML -> PDF named `name`, offered through the share sheet. */
export async function savePdf(html, name = "document.pdf") {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const target = new File(Paths.cache, String(name).replace(/[^\w.-]+/g, "_"));
  if (target.exists) target.delete();
  await new File(uri).move(target);
  await shareFile(target.uri, { mimeType: "application/pdf", dialogTitle: name });
}

export class jsPDF {
  parts = [];
  size = 12;
  y = 0;
  setFontSize(n) { this.size = n; }
  setFont() {}
  setTextColor() {}
  splitTextToSize(text) { return [String(text)]; }
  text(value, x, y) {
    this.y = y;
    this.parts.push(`<p style="font-size:${this.size}pt;margin:0 0 6pt">${escapeHtml(Array.isArray(value) ? value.join(" ") : value)}</p>`);
  }
  addTable(head = [], body = []) {
    const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${escapeHtml(c?.content ?? c)}</${tag}>`).join("")}</tr>`;
    this.parts.push(`<table>${head.map((r) => row(r, "th")).join("")}${body.map((r) => row(r, "td")).join("")}</table>`);
    this.lastAutoTable = { finalY: this.y + 10 };
  }
  save(name) {
    return savePdf(`<html><head><meta charset="utf-8"><style>@page{margin:14mm}body{font-family:Helvetica,Arial,sans-serif;color:#141414}table{width:100%;border-collapse:collapse;margin:8pt 0 12pt;font-size:10pt}th{background:#2980b9;color:#fff;text-align:left}th,td{padding:5pt;border:0.5pt solid #ddd}</style></head><body>${this.parts.join("")}</body></html>`, name);
  }
}
export default jsPDF;
