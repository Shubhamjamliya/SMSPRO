import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, FileArchive, FileText, Image, Loader2, QrCode, Share2, Trash2, X } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Pager, Panel, Table, btnOutline, btnPrimary, fmtDateTime, inputCls } from "../adminUi";

const LIMIT = 20;
const MAX = 500;
const STATUS_TONE = { unassigned: "gray", reserved: "amber", active: "green", paused: "amber", revoked: "red" };
const STATUS_LABEL = { unassigned: "Blank", reserved: "Pending approval", active: "Linked", paused: "Paused", revoked: "Revoked" };
const TYPE_LABEL = { self: "Personal", vehicle: "Vehicle", person: "Family", item: "Item" };

function BatchDrawer({ id, onClose }) {
  const [batch, setBatch] = useState(null);
  const [busy, setBusy] = useState("");

  const reload = useCallback(() => {
    securityAdminApi.batch(id).then(setBatch).catch((e) => toast.error(adminErrorMessage(e)));
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  const blankCount = batch?.tags?.filter((t) => t.status === "unassigned").length || 0;

  const removeTag = async (tag) => {
    if (!window.confirm(`Delete QR ${tag.displayCode}? It will stop working permanently. If it is already printed, throw the sticker away.`)) return;
    setBusy(`del:${tag.id}`);
    try {
      await securityAdminApi.deleteBatchTag(id, tag.id);
      toast.success(`QR ${tag.displayCode} deleted`);
      reload();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const removeBlank = async () => {
    const linked = (batch?.tags?.length || 0) - blankCount;
    const text = linked
      ? `Delete all ${blankCount} blank QRs in ${batch.batchNo}? The ${linked} QRs already in use are kept.`
      : `Delete the whole batch ${batch.batchNo} (${blankCount} QRs)? They stop working permanently.`;
    if (!window.confirm(text)) return;
    setBusy("del:all");
    try {
      const r = await securityAdminApi.deleteBatch(id);
      toast.success(r.batchDeleted ? "Batch deleted" : `${r.deleted} blank QRs deleted`);
      if (r.batchDeleted) onClose();
      else reload();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const download = async (format) => {
    setBusy(format);
    try {
      await securityAdminApi.downloadBatch(id, format, `shuzox-${batch.batchNo}.${format}`);
    } catch (e) {
      toast.error(adminErrorMessage(e, "Download failed"));
    } finally {
      setBusy("");
    }
  };

  const share = async (tag) => {
    setBusy(tag.id);
    try {
      // On a phone, hand the image straight to the share sheet (WhatsApp, etc.);
      // elsewhere just download it.
      if (navigator.canShare) {
        const file = new File([await securityAdminApi.batchTagBlob(id, tag.id)], `shuzox-${tag.code}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Shuzox QR", text: `Shuzox QR ${tag.displayCode}` });
          return;
        }
      }
      await securityAdminApi.downloadBatchTag(id, tag.id, `shuzox-${tag.code}.png`);
    } catch (e) {
      if (e?.name !== "AbortError") toast.error(adminErrorMessage(e, "Could not share"));
    } finally {
      setBusy("");
    }
  };

  const columns = [
    { key: "serial", label: "#", render: (t) => <span className="text-gray-500">{t.serial}</span> },
    { key: "code", label: "QR code", render: (t) => <span className="font-mono text-[13px] font-semibold tracking-wider">{t.displayCode}</span> },
    { key: "status", label: "Status", render: (t) => <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status] || t.status}</Badge> },
    {
      key: "linked",
      label: "Linked to",
      render: (t) =>
        t.member ? (
          <div>
            <p className="font-medium">{t.member.name}</p>
            <p className="text-xs text-gray-500">
              ID card{t.member.group ? ` · ${t.member.group}` : ""} · {t.member.org}
            </p>
          </div>
        ) : t.asset ? (
          <div>
            <p className="font-medium">{t.asset.label}</p>
            <p className="text-xs text-gray-500">
              {TYPE_LABEL[t.asset.type]}
              {t.asset.plateNo ? ` · ${t.asset.plateNo}` : ""} · {fmtDateTime(t.claimedAt)}
            </p>
          </div>
        ) : (
          <span className="text-gray-400">—</span>
        ),
    },
    {
      key: "owner",
      label: "Owner",
      render: (t) => (t.owner ? <div><p>{t.owner.name || "—"}</p><p className="text-xs text-gray-500">{t.owner.phone}</p></div> : <span className="text-gray-400">—</span>),
    },
    { key: "scans", label: "Scans", render: (t) => <span className="text-xs text-gray-600">{t.scanCount}</span> },
    {
      key: "actions",
      label: "",
      className: "text-right",
      render: (t) => (
        <div className="flex justify-end gap-1.5">
          <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs`} disabled={busy === t.id} onClick={() => share(t)}>
            {busy === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Share2 className="h-3.5 w-3.5" />} PNG
          </button>
          {t.status === "unassigned" ? (
            <button
              type="button"
              className={`${btnOutline} h-8 px-2 text-xs text-rose-700`}
              disabled={busy === `del:${t.id}`}
              onClick={() => removeTag(t)}
              aria-label={`Delete QR ${t.displayCode}`}
              title="Delete this blank QR"
            >
              {busy === `del:${t.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="inline-block w-8" title="In use — revoke it from Tags & owners instead" />
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div className="h-full w-full max-w-4xl overflow-y-auto bg-gray-50 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#A97E2C]">QR batch</p>
            <h2 className="mt-1 text-xl font-extrabold text-gray-900">{batch?.batchNo || "…"}</h2>
            {batch ? (
              <p className="text-sm text-gray-500">
                {batch.count} QRs · created {fmtDateTime(batch.createdAt)}
                {batch.note ? ` · ${batch.note}` : ""}
              </p>
            ) : null}
          </div>
          <button type="button" onClick={onClose} className={`${btnOutline} h-9 w-9 px-0`} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} disabled={!batch || busy === "pdf"} onClick={() => download("pdf")}>
            {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} Print sheet (PDF)
          </button>
          <button type="button" className={btnOutline} disabled={!batch || busy === "zip"} onClick={() => download("zip")}>
            {busy === "zip" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />} All as images (ZIP)
          </button>
          {blankCount ? (
            <button type="button" className={`${btnOutline} ml-auto text-rose-700`} disabled={busy === "del:all"} onClick={removeBlank}>
              {busy === "del:all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {blankCount === batch.tags.length ? "Delete batch" : `Delete ${blankCount} blank QRs`}
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-gray-500">
          PDF: 9 stickers per A4 page for printing. ZIP: one PNG per QR to send from a phone. Use “PNG” on a row to share a single QR.
          Only blank QRs can be deleted; a QR already in use is revoked from Tags &amp; owners instead.
        </p>
        <div className="mt-4">
          <Table columns={columns} rows={batch?.tags || []} loading={!batch} empty="No QRs in this batch." />
        </div>
      </div>
    </div>
  );
}

export default function SecurityAdminQrBatches() {
  const [count, setCount] = useState("10");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await securityAdminApi.batches({ page, limit: LIMIT }));
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const n = Number(count);
  const valid = Number.isInteger(n) && n >= 1 && n <= MAX;

  const create = async (e) => {
    e.preventDefault();
    if (!valid) return toast.error(`Enter a number from 1 to ${MAX}`);
    setCreating(true);
    try {
      const batch = await securityAdminApi.createBatch({ count: n, note: note.trim() || undefined });
      toast.success(`${batch.count} QRs created — ${batch.batchNo}`);
      setNote("");
      setPage(1);
      await load();
      setOpenId(batch.id);
    } catch (err) {
      toast.error(adminErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const removeBatch = async (b) => {
    const blank = b.counts.unassigned;
    const inUse = b.count - blank;
    const text = inUse
      ? `Delete the ${blank} blank QRs in ${b.batchNo}? The ${inUse} QRs already in use are kept.`
      : `Delete the whole batch ${b.batchNo} (${blank} QRs)? They stop working permanently.`;
    if (!window.confirm(text)) return;
    setBusy(`${b.id}:del`);
    try {
      const r = await securityAdminApi.deleteBatch(b.id);
      toast.success(r.batchDeleted ? "Batch deleted" : `${r.deleted} blank QRs deleted`);
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const download = async (b, format) => {
    setBusy(`${b.id}:${format}`);
    try {
      await securityAdminApi.downloadBatch(b.id, format, `shuzox-${b.batchNo}.${format}`);
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e, "Download failed"));
    } finally {
      setBusy("");
    }
  };

  const columns = [
    {
      key: "batch",
      label: "Batch",
      render: (b) => (
        <button type="button" className="text-left" onClick={() => setOpenId(b.id)}>
          <p className="font-mono text-[13px] font-semibold text-gray-900 underline-offset-2 hover:underline">{b.batchNo}</p>
          <p className="text-xs text-gray-500">{b.note || "—"}</p>
        </button>
      ),
    },
    { key: "created", label: "Created", render: (b) => <div className="text-xs text-gray-600"><p>{fmtDateTime(b.createdAt)}</p><p className="text-gray-400">{b.createdByName}</p></div> },
    { key: "count", label: "QRs", render: (b) => <span className="font-semibold tabular-nums">{b.count}</span> },
    {
      key: "usage",
      label: "Usage",
      render: (b) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone="green">{b.counts.active + b.counts.paused} linked</Badge>
          {b.counts.reserved ? <Badge tone="amber">{b.counts.reserved} pending</Badge> : null}
          <Badge tone="gray">{b.counts.unassigned} blank</Badge>
        </div>
      ),
    },
    { key: "downloads", label: "Downloads", render: (b) => <span className="text-xs text-gray-600">{b.downloads}</span> },
    {
      key: "actions",
      label: "",
      className: "text-right",
      render: (b) => (
        <div className="flex justify-end gap-1.5">
          <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs`} disabled={busy === `${b.id}:pdf`} onClick={() => download(b, "pdf")}>
            {busy === `${b.id}:pdf` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} PDF
          </button>
          <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs`} disabled={busy === `${b.id}:zip`} onClick={() => download(b, "zip")}>
            {busy === `${b.id}:zip` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Image className="h-3.5 w-3.5" />} PNGs
          </button>
          <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs`} onClick={() => setOpenId(b.id)}>
            View
          </button>
          {b.counts.unassigned ? (
            <button
              type="button"
              className={`${btnOutline} h-8 px-2 text-xs text-rose-700`}
              disabled={busy === `${b.id}:del`}
              onClick={() => removeBatch(b)}
              aria-label={`Delete blank QRs of ${b.batchNo}`}
              title={b.counts.unassigned === b.count ? "Delete batch" : "Delete blank QRs"}
            >
              {busy === `${b.id}:del` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <AdminPage>
      <AdminHeader title="Create QR's" subtitle="Generate blank Shuzox QRs to print or share. Each QR can be linked to one thing by the user who scans it." onRefresh={load} refreshing={loading} />

      <Panel title="Generate new QRs">
        <form onSubmit={create} className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold text-gray-700">
            Number of QRs
            <input
              type="number"
              min={1}
              max={MAX}
              className={`${inputCls} mt-1 block w-36`}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              required
            />
          </label>
          <label className="min-w-[220px] flex-1 text-sm font-semibold text-gray-700">
            Note <span className="font-normal text-gray-400">(optional)</span>
            <input className={`${inputCls} mt-1 block w-full`} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Delhi school drive, March" />
          </label>
          <button type="submit" className={btnPrimary} disabled={creating || !valid}>
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
            {creating ? "Generating…" : `Generate ${valid ? n : ""} QR${n === 1 ? "" : "s"}`}
          </button>
        </form>
        <p className="mt-3 text-xs text-gray-500">Up to {MAX} at a time. Every QR carries Shuzox branding and its code printed below it.</p>
      </Panel>

      <Table columns={columns} rows={data?.batches || []} loading={loading && !data} empty="No QRs generated yet." />
      <Pager page={page} total={data?.total} limit={LIMIT} onPage={setPage} />

      {openId ? <BatchDrawer id={openId} onClose={() => (setOpenId(""), load())} /> : null}
    </AdminPage>
  );
}
