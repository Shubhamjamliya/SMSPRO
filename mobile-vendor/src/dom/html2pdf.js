// html2pdf().from(html).set({ filename }).save()
import { savePdf } from "./pdf";

export default function html2pdf() {
  let html = "";
  let options = {};
  const job = {
    from(v) { html = String(v); return job; },
    set(v) { options = { ...options, ...v }; return job; },
    save: () => savePdf(/<html/i.test(html) ? html : `<html><head><meta charset="utf-8"><style>@page{margin:8mm}</style></head><body>${html}</body></html>`, options.filename),
  };
  return job;
}
