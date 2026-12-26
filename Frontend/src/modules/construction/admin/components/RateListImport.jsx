import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileUp } from "lucide-react";
import Button from "@/shared/components/ui/Button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import constructionAdminApi from "../services/adminApi";
import { readRateList } from "../utils/rateCard";
import { fullMoney } from "../../shared/format";
import { CN_DIALOG_CONTENT_CLASS } from "../utils/adminTheme";

const range = (min, max) => (min === "" && max === "" ? "—" : `${fullMoney(min)} to ${fullMoney(max)}`);

/** Load a rate list from a CSV file: choose it, look it over, then import. Nothing is saved before that. */
export default function RateListImport({ existing, onImported }) {
  const input = useRef(null);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);

  const known = new Set(existing.map((i) => `${i.group}|${i.name}`.toLowerCase()));
  const isKnown = (r) => known.has(`${r.group}|${r.name}`.toLowerCase());

  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
      toast.error("Choose a CSV file. In Excel: File, Save As, CSV UTF-8.");
      return;
    }
    try {
      const list = readRateList(await file.text());
      if (!list.length) throw new Error("There are no rates under the heading row.");
      setRows(list);
    } catch (error) {
      toast.error(error.message);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const { created, updated, unchanged } = await constructionAdminApi.importRateList(rows);
      toast.success(`${created} added, ${updated} updated${unchanged ? `, ${unchanged} already the same` : ""}`);
      setRows(null);
      onImported();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not import the list");
    } finally {
      setBusy(false);
    }
  };

  const updates = rows ? rows.filter(isKnown).length : 0;
  return (
    <>
      <input ref={input} type="file" accept=".csv,.tsv,.txt" className="hidden" aria-label="Rate list file" onChange={choose} />
      <Button variant="outline" onClick={() => input.current?.click()}><FileUp className="mr-1.5 h-4 w-4" /> Import list</Button>
      <Dialog open={Boolean(rows)} onOpenChange={(open) => !open && !busy && setRows(null)}>
        <DialogContent className={`${CN_DIALOG_CONTENT_CLASS} max-w-4xl`}>
          <DialogHeader className="shrink-0 border-b border-gray-100 px-4 py-3.5 pr-12 text-left sm:px-5">
            <DialogTitle className="text-base">Import {rows?.length} items</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-auto px-4 py-4 sm:px-5">
            <p className="mb-3 text-sm text-gray-600">
              {rows ? `${rows.length - updates} new, ${updates} already on the rate card.` : ""} New items start in the middle of their range. An item you already have keeps its own rate if it still fits. Quotations already sent do not change.
            </p>
            <table className="w-full min-w-[42rem] text-sm">
              <thead className="text-left text-xs text-gray-500">
                <tr><th className="py-1 font-medium">Item</th><th className="py-1 font-medium">Per</th><th className="py-1 text-right font-medium">Without material</th><th className="py-1 text-right font-medium">With material</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(rows || []).map((r, i) => (
                  <tr key={i}>
                    <td className="py-1.5 pr-3"><span className="text-gray-900">{r.name}</span><span className="block text-xs text-gray-500">{r.group}{r.description ? ` · ${r.description}` : ""}{isKnown(r) ? " · update" : ""}</span></td>
                    <td className="py-1.5 pr-3 text-gray-600">{r.unit}</td>
                    <td className="py-1.5 text-right tabular-nums">{range(r.withoutMin, r.withoutMax)}</td>
                    <td className="py-1.5 text-right tabular-nums">{range(r.withMin, r.withMax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-gray-100 px-4 py-3 sm:px-5">
            <Button variant="outline" onClick={() => setRows(null)} disabled={busy}>Cancel</Button>
            <Button isLoading={busy} onClick={save}>Import {rows?.length} items</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
