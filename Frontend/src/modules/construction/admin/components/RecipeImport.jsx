import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileUp } from "lucide-react";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { readRecipes } from "../utils/rateCard";

/** Load draft recipes from a CSV file. They arrive unchecked, so nothing uses them until the engineer ticks each one. */
export default function RecipeImport({ onImported }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const rows = readRecipes(await file.text());
      if (!rows.length) throw new Error("There are no materials under the heading row.");
      const { saved, kept } = await constructionAdminApi.importRecipes(rows);
      toast.success(`${saved} draft recipe${saved === 1 ? "" : "s"} loaded${kept ? `, ${kept} already checked and kept` : ""}. Your engineer must check each one.`);
      onImported();
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message || "Could not import the recipes");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <input ref={input} type="file" accept=".csv,.tsv,.txt" className="hidden" aria-label="Recipe file" onChange={choose} />
      <Button variant="outline" isLoading={busy} onClick={() => input.current?.click()}><FileUp className="mr-1.5 h-4 w-4" /> Import recipes</Button>
    </>
  );
}
