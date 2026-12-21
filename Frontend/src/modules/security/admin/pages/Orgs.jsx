import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Building2, GraduationCap, Loader2, Plus, Search } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Field, Modal, Pager, Table, btnOutline, btnPrimary, fmtDateTime, inputCls } from "../adminUi";

const LIMIT = 20;
export const ORG_TYPE_LABEL = { school: "School", office: "Office" };

function CreateOrg({ onClose, onCreated }) {
  const [form, setForm] = useState({ type: "school", name: "", phone: "", address: "" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const org = await securityAdminApi.createOrg({ ...form, phone: form.phone.trim() || undefined, address: form.address.trim() || undefined });
      toast.success(`${org.name} created`);
      onCreated(org);
    } catch (err) {
      toast.error(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="New school or office"
      subtitle="You can add staff, members and the logo on the next screen."
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnOutline} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="create-org" className={btnPrimary} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create
          </button>
        </>
      }
    >
      <form id="create-org" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {[
            ["school", "School", GraduationCap],
            ["office", "Office", Building2],
          ].map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => setForm((f) => ({ ...f, type: value }))}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-semibold ${
                form.type === value ? "border-gray-900 bg-gray-50 text-gray-900" : "border-gray-200 text-gray-500"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
        <Field label="Name">
          <input className={`${inputCls} w-full`} value={form.name} onChange={set("name")} maxLength={120} required placeholder={form.type === "school" ? "e.g. Delhi Public School, Indore" : "e.g. Acme Logistics Pvt Ltd"} />
        </Field>
        <Field label={form.type === "school" ? "School phone" : "Reception phone"} hint="(shown as “Call” when a card is scanned)">
          <input className={`${inputCls} w-full`} value={form.phone} onChange={set("phone")} inputMode="tel" maxLength={16} placeholder="0731 2345678 or 98765 43210" />
        </Field>
        <Field label="Address" hint="(optional)">
          <textarea className={`${inputCls} h-20 w-full py-2`} value={form.address} onChange={set("address")} maxLength={300} />
        </Field>
      </form>
    </Modal>
  );
}

export default function SecurityAdminOrgs() {
  const navigate = useNavigate();
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await securityAdminApi.orgs({ page, limit: LIMIT, type: type || undefined, search: query || undefined }));
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [page, type, query]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    {
      key: "name",
      label: "Name",
      render: (o) => (
        <button type="button" className="flex items-center gap-3 text-left" onClick={() => navigate(`/admin/security/orgs/${o.id}`)}>
          {o.logoUrl ? (
            <img src={o.logoUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
              {o.type === "school" ? <GraduationCap className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
            </span>
          )}
          <span>
            <span className="block font-semibold text-gray-900 underline-offset-2 hover:underline">{o.name}</span>
            <span className="block font-mono text-xs text-gray-500">{o.orgNo}</span>
          </span>
        </button>
      ),
    },
    { key: "type", label: "Type", render: (o) => <Badge tone={o.type === "school" ? "amber" : "gray"}>{ORG_TYPE_LABEL[o.type]}</Badge> },
    {
      key: "members",
      label: "Members",
      render: (o) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone="gray">{o.counts.members} {o.type === "school" ? "students & staff" : "employees"}</Badge>
          {o.counts.withoutQr ? <Badge tone="amber">{o.counts.withoutQr} without QR</Badge> : o.counts.members ? <Badge tone="green">All have QR</Badge> : null}
        </div>
      ),
    },
    { key: "staff", label: "Staff logins", render: (o) => <span className="text-xs text-gray-600">{o.staff.length}</span> },
    { key: "status", label: "Status", render: (o) => <Badge tone={o.status === "active" ? "green" : "gray"}>{o.status === "active" ? "Active" : "Inactive"}</Badge> },
    { key: "created", label: "Created", render: (o) => <span className="text-xs text-gray-600">{fmtDateTime(o.createdAt)}</span> },
  ];

  return (
    <AdminPage>
      <AdminHeader
        title="Schools & offices"
        subtitle="Organisations whose students or employees carry a QR ID card."
        onRefresh={load}
        refreshing={loading}
        actions={
          <button type="button" className={btnPrimary} onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New
          </button>
        }
      />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(search.trim());
        }}
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input className={`${inputCls} w-full pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or ORG number" />
        </div>
        <select
          className={inputCls}
          value={type}
          onChange={(e) => {
            setPage(1);
            setType(e.target.value);
          }}
        >
          <option value="">All types</option>
          <option value="school">Schools</option>
          <option value="office">Offices</option>
        </select>
      </form>

      <Table columns={columns} rows={data?.orgs || []} loading={loading && !data} empty="No schools or offices yet. Create the first one." />
      <Pager page={page} total={data?.total} limit={LIMIT} onPage={setPage} />

      {creating ? <CreateOrg onClose={() => setCreating(false)} onCreated={(org) => navigate(`/admin/security/orgs/${org.id}`)} /> : null}
    </AdminPage>
  );
}
