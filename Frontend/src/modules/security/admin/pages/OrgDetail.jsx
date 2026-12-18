import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Field, Modal, Pager, Panel, Stat, Table, btnOutline, btnPrimary, inputCls } from "../adminUi";
import { downloadTemplate, readMemberSheet } from "../orgSheet";
import { ORG_TYPE_LABEL } from "./Orgs";

const LIMIT = 50;
const ROLE_LABEL = { manager: "Manager", gate: "Gate / reception", driver: "Bus driver" };
const KIND_LABEL = { student: "Student", teacher: "Teacher", employee: "Employee" };
const BLOOD_GROUPS = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const TAG_TONE = { active: "green", paused: "amber", revoked: "red" };

/** What the org calls its groups: class / section for a school, department / designation for an office. */
const labelsFor = (type) =>
  type === "school"
    ? { group: "Class", groups: "classes", subGroup: "Section", idNo: "Roll no.", people: "Parents", members: "Students & staff" }
    : { group: "Department", groups: "departments", subGroup: "Designation", idNo: "Employee ID", people: "Emergency contacts", members: "Employees" };

function ImageUpload({ value, onChange, label = "Upload", folder }) {
  const [busy, setBusy] = useState(false);
  const pick = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await securityAdminApi.uploadImage(file, folder));
    } catch (e) {
      toast.error(adminErrorMessage(e, "Could not upload the image"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-3">
      {value ? <img src={value} alt="" className="h-14 w-14 rounded-xl border border-gray-200 object-cover" /> : <span className="h-14 w-14 rounded-xl bg-gray-100" />}
      <label className={`${btnOutline} cursor-pointer`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {value ? "Change" : label}
        <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {value ? (
        <button type="button" className="text-xs font-semibold text-rose-700" onClick={() => onChange("")}>
          Remove
        </button>
      ) : null}
    </div>
  );
}

// ==================== Organisation ====================

function EditOrg({ org, onClose, onSaved }) {
  const [form, setForm] = useState({ name: org.name, phone: org.phone, address: org.address, logoUrl: org.logoUrl, status: org.status });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      onSaved(await securityAdminApi.updateOrg(org.id, form));
      toast.success("Saved");
    } catch (err) {
      toast.error(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Edit ${ORG_TYPE_LABEL[org.type].toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnOutline} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="edit-org" className={btnPrimary} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save
          </button>
        </>
      }
    >
      <form id="edit-org" onSubmit={submit} className="space-y-4">
        <Field label="Logo" hint="(printed on every ID card)">
          <ImageUpload value={form.logoUrl} onChange={(logoUrl) => setForm((f) => ({ ...f, logoUrl }))} folder="security/orgs" />
        </Field>
        <Field label="Name">
          <input className={`${inputCls} w-full`} value={form.name} onChange={set("name")} maxLength={120} required />
        </Field>
        <Field label="Phone" hint="(the “Call” button on a scanned card)">
          <input className={`${inputCls} w-full`} value={form.phone} onChange={set("phone")} inputMode="tel" maxLength={16} />
        </Field>
        <Field label="Address">
          <textarea className={`${inputCls} h-20 w-full py-2`} value={form.address} onChange={set("address")} maxLength={300} />
        </Field>
        <Field label="Status" hint="(inactive: every card of this organisation stops working)">
          <select className={`${inputCls} w-full`} value={form.status} onChange={set("status")}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>
      </form>
    </Modal>
  );
}

function StaffPanel({ org, onSaved }) {
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("manager");
  const [busy, setBusy] = useState(false);

  const save = async (staff, done) => {
    setBusy(true);
    try {
      onSaved(await securityAdminApi.updateOrg(org.id, { staff: staff.map(({ phone: p, name: n, role: r }) => ({ phone: p, name: n, role: r })) }));
      done?.();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const add = (e) => {
    e.preventDefault();
    const ten = phone.replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(ten)) return toast.error("Enter a valid 10-digit mobile number");
    if (org.staff.some((s) => s.phone === ten)) return toast.error("This number is already on the staff list");
    save([...org.staff, { phone: ten, name: name.trim(), role }], () => {
      setPhone("");
      setName("");
      toast.success("Staff added");
    });
  };

  const remove = (s) => {
    if (!window.confirm(`Remove ${s.name || s.phone} from the staff?`)) return;
    save(org.staff.filter((x) => x.id !== s.id));
  };

  return (
    <Panel title="Staff logins">
      <p className="-mt-1 mb-3 text-xs text-gray-500">
        Staff sign in to the Shuzox app with this mobile number and see the {org.type === "school" ? "school" : "office"} there. No separate password.
      </p>
      {org.staff.length ? (
        <ul className="mb-4 divide-y divide-gray-100 rounded-xl border border-gray-200">
          {org.staff.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-gray-900">{s.name || "—"}</p>
                <p className="text-xs text-gray-500">
                  +91 {s.phone} · {ROLE_LABEL[s.role]} {s.linked ? "" : "· not signed up yet"}
                </p>
              </div>
              <button type="button" className={`${btnOutline} h-8 px-2 text-rose-700`} disabled={busy} onClick={() => remove(s)} aria-label={`Remove ${s.phone}`}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">No staff yet. Add at least one manager.</p>
      )}
      <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
        <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" maxLength={14} placeholder="Mobile number" />
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Name" />
        <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value)}>
          {Object.entries(ROLE_LABEL)
            .filter(([r]) => org.type === "school" || r !== "driver")
            .map(([r, l]) => (
              <option key={r} value={r}>
                {l}
              </option>
            ))}
        </select>
        <button type="submit" className={btnPrimary} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
        </button>
      </form>
    </Panel>
  );
}

// ==================== Members ====================

const emptyPerson = { name: "", phone: "", relation: "" };

function PeopleEditor({ title, hint, people, onChange, max, relationPlaceholder }) {
  const update = (i, k, v) => onChange(people.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  return (
    <div>
      <p className="text-sm font-semibold text-gray-700">
        {title} {hint ? <span className="font-normal text-gray-400">{hint}</span> : null}
      </p>
      <div className="mt-1 space-y-2">
        {people.map((p, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_0.8fr_auto] gap-2">
            <input className={inputCls} value={p.name} onChange={(e) => update(i, "name", e.target.value)} placeholder="Name" maxLength={60} />
            <input className={inputCls} value={p.phone} onChange={(e) => update(i, "phone", e.target.value)} placeholder="Mobile" inputMode="numeric" maxLength={14} />
            <input className={inputCls} value={p.relation} onChange={(e) => update(i, "relation", e.target.value)} placeholder={relationPlaceholder} maxLength={30} />
            <button type="button" className={`${btnOutline} px-2.5`} onClick={() => onChange(people.filter((_, j) => j !== i))} aria-label="Remove">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {people.length < max ? (
          <button type="button" className="text-xs font-semibold text-gray-700 underline underline-offset-2" onClick={() => onChange([...people, { ...emptyPerson }])}>
            + Add
          </button>
        ) : null}
      </div>
    </div>
  );
}

function MemberForm({ org, member, onClose, onSaved }) {
  const L = labelsFor(org.type);
  const [form, setForm] = useState(() => ({
    kind: member?.kind || (org.type === "school" ? "student" : "employee"),
    name: member?.name || "",
    idNo: member?.idNo || "",
    group: member?.group || "",
    subGroup: member?.subGroup || "",
    phone: member?.phone || "",
    photoUrl: member?.photoUrl || "",
    bloodGroup: member?.bloodGroup || "",
    medicalNotes: member?.medicalNotes || "",
    address: member?.address || "",
    guardians: member?.guardians?.length ? member.guardians : [{ ...emptyPerson }],
    pickupPersons: member?.pickupPersons || [],
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const filled = (list) => list.filter((p) => p.name.trim() || p.phone.trim());

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { ...form, guardians: filled(form.guardians), pickupPersons: filled(form.pickupPersons) };
    try {
      if (member) {
        delete body.kind;
        await securityAdminApi.updateOrgMember(org.id, member.id, body);
      } else {
        await securityAdminApi.createOrgMember(org.id, body);
      }
      toast.success(member ? "Saved" : `${form.name} added`);
      onSaved();
    } catch (err) {
      toast.error(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const student = form.kind === "student";
  return (
    <Modal
      wide
      title={member ? `Edit ${member.name}` : `Add ${org.type === "school" ? "student or teacher" : "employee"}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnOutline} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="member-form" className={btnPrimary} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {member ? "Save" : "Add"}
          </button>
        </>
      }
    >
      <form id="member-form" onSubmit={submit} className="space-y-4">
        {org.type === "school" && !member ? (
          <div className="flex gap-2">
            {["student", "teacher"].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setForm((f) => ({ ...f, kind: k }))}
                className={`rounded-lg border-2 px-3 py-1.5 text-sm font-semibold ${form.kind === k ? "border-gray-900 text-gray-900" : "border-gray-200 text-gray-500"}`}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        ) : null}
        <Field label="Photo" hint="(printed on the ID card)">
          <ImageUpload value={form.photoUrl} onChange={(photoUrl) => setForm((f) => ({ ...f, photoUrl }))} folder="security/org-members" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name">
            <input className={`${inputCls} w-full`} value={form.name} onChange={set("name")} maxLength={80} required />
          </Field>
          <Field label={student ? L.idNo : org.type === "school" ? "Staff ID" : L.idNo}>
            <input className={`${inputCls} w-full`} value={form.idNo} onChange={set("idNo")} maxLength={30} />
          </Field>
          <Field label={student ? L.group : org.type === "school" ? "Subject / department" : L.group}>
            <input className={`${inputCls} w-full`} value={form.group} onChange={set("group")} maxLength={40} />
          </Field>
          <Field label={student ? L.subGroup : "Designation"}>
            <input className={`${inputCls} w-full`} value={form.subGroup} onChange={set("subGroup")} maxLength={40} />
          </Field>
          {!student ? (
            <Field label="Own mobile">
              <input className={`${inputCls} w-full`} value={form.phone} onChange={set("phone")} inputMode="numeric" maxLength={14} />
            </Field>
          ) : null}
          <Field label="Blood group">
            <select className={`${inputCls} w-full`} value={form.bloodGroup} onChange={set("bloodGroup")}>
              {BLOOD_GROUPS.map((b) => (
                <option key={b} value={b}>
                  {b || "—"}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <PeopleEditor
          title={student ? L.people : "Emergency contacts"}
          hint={student ? "(get alerts; the first one can be called from the card through a masked call)" : "(alerted in an emergency)"}
          people={form.guardians}
          onChange={(guardians) => setForm((f) => ({ ...f, guardians }))}
          max={4}
          relationPlaceholder={student ? "Father / Mother" : "Relation"}
        />
        {student ? (
          <PeopleEditor
            title="Approved for pickup"
            hint="(checked at the school gate)"
            people={form.pickupPersons}
            onChange={(pickupPersons) => setForm((f) => ({ ...f, pickupPersons }))}
            max={6}
            relationPlaceholder="Uncle / driver"
          />
        ) : null}
        <Field label="Medical notes" hint="(shown only after someone raises an emergency)">
          <input className={`${inputCls} w-full`} value={form.medicalNotes} onChange={set("medicalNotes")} maxLength={200} placeholder="Allergies, conditions" />
        </Field>
        <Field label="Address" hint="(not shown to people who scan)">
          <input className={`${inputCls} w-full`} value={form.address} onChange={set("address")} maxLength={300} />
        </Field>
      </form>
    </Modal>
  );
}

function ImportMembers({ org, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const L = labelsFor(org.type);

  const pick = async (f) => {
    if (!f) return;
    setFile(f);
    setResult(null);
    try {
      setParsed(await readMemberSheet(f));
    } catch (e) {
      setParsed(null);
      toast.error(e.message || "Could not read that file");
    }
  };

  const upload = async () => {
    setBusy(true);
    try {
      const r = await securityAdminApi.importOrgMembers(org.id, parsed.rows);
      setResult(r);
      if (r.created || r.updated) onDone();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const preview = parsed?.rows.slice(0, 5) || [];
  return (
    <Modal
      wide
      title={`Upload ${L.members.toLowerCase()}`}
      subtitle="Excel (.xlsx) or CSV. The first row must be the column names. Existing roll numbers / IDs are updated, not duplicated."
      onClose={onClose}
      footer={
        result ? (
          <button type="button" className={btnPrimary} onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <button type="button" className={btnOutline} onClick={() => downloadTemplate(org.type)}>
              <FileSpreadsheet className="h-4 w-4" /> Download template
            </button>
            <button type="button" className={btnPrimary} disabled={!parsed?.rows.length || busy} onClick={upload}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload {parsed?.rows.length || ""} rows
            </button>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-2xl font-extrabold text-emerald-800">{result.created}</p>
              <p className="text-xs text-emerald-700">added</p>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-2xl font-extrabold text-gray-800">{result.updated}</p>
              <p className="text-xs text-gray-600">updated</p>
            </div>
            <div className={`rounded-xl p-3 ${result.failed ? "bg-rose-50" : "bg-gray-50"}`}>
              <p className={`text-2xl font-extrabold ${result.failed ? "text-rose-800" : "text-gray-800"}`}>{result.failed}</p>
              <p className="text-xs text-gray-600">need fixing</p>
            </div>
          </div>
          {result.errors.length ? (
            <div className="max-h-64 overflow-y-auto rounded-xl border border-rose-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-rose-50 text-rose-800">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Problem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100">
                  {result.errors.map((e) => (
                    <tr key={e.row}>
                      <td className="px-3 py-1.5 tabular-nums">{e.row}</td>
                      <td className="px-3 py-1.5">{e.name || "—"}</td>
                      <td className="px-3 py-1.5 text-rose-800">{e.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {result.failed ? <p className="text-xs text-gray-500">Fix these rows in the sheet and upload it again. Rows already added will be updated, not duplicated.</p> : null}
        </div>
      ) : (
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gray-300 px-4 py-8 text-center hover:bg-gray-50">
            <FileSpreadsheet className="h-8 w-8 text-gray-400" />
            <span className="text-sm font-semibold text-gray-800">{file ? file.name : "Choose a file"}</span>
            <span className="text-xs text-gray-500">
              {org.type === "school"
                ? "Columns: Name, Class, Section, Roll No, Father Name, Father Phone, Mother Name, Mother Phone, Blood Group…"
                : "Columns: Name, Department, Designation, Employee ID, Phone, Emergency Name, Emergency Phone…"}
            </span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {parsed ? (
            <>
              <p className="text-sm text-gray-700">
                <b>{parsed.rows.length}</b> rows found.
                {parsed.ignored.length ? <span className="text-amber-700"> Columns not used: {parsed.ignored.join(", ")}.</span> : null}
              </p>
              {preview.length ? (
                <div className="overflow-x-auto rounded-xl border border-gray-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 text-gray-500">
                      <tr>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">{L.group}</th>
                        <th className="px-3 py-2">{L.subGroup}</th>
                        <th className="px-3 py-2">{L.idNo}</th>
                        <th className="px-3 py-2">{L.people}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {preview.map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5 font-medium">{r.name || <span className="text-rose-600">missing</span>}</td>
                          <td className="px-3 py-1.5">{r.group || "—"}</td>
                          <td className="px-3 py-1.5">{r.subGroup || "—"}</td>
                          <td className="px-3 py-1.5">{r.idNo || "—"}</td>
                          <td className="px-3 py-1.5">{r.guardians?.map((g) => `${g.name} ${g.phone}`).join(", ") || <span className="text-amber-700">none</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {parsed.rows.length > 5 ? <p className="text-xs text-gray-500">Showing the first 5 rows.</p> : null}
            </>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

function IssueQrs({ org, groups, onClose, onDone }) {
  const [batches, setBatches] = useState(null);
  const [batchId, setBatchId] = useState("");
  const [group, setGroup] = useState("");
  const [busy, setBusy] = useState(false);
  const L = labelsFor(org.type);

  useEffect(() => {
    securityAdminApi
      .batches({ limit: 100 })
      .then((d) => setBatches((d?.batches || []).filter((b) => b.counts.unassigned > 0)))
      .catch((e) => toast.error(adminErrorMessage(e)));
  }, []);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await securityAdminApi.issueOrgQrs(org.id, { batchId: batchId || undefined, group: group || undefined });
      (r.missing ? toast.warning : toast.success)(r.message);
      onDone();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Issue ID-card QRs"
      subtitle={`Every active member without a QR gets one. ${org.counts.withoutQr} need one right now.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnOutline} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={btnPrimary} disabled={busy || !org.counts.withoutQr} onClick={submit}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />} Issue QRs
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Take the QRs from">
          <select className={`${inputCls} w-full`} value={batchId} onChange={(e) => setBatchId(e.target.value)} disabled={!batches}>
            <option value="">Generate new QRs for this {org.type === "school" ? "school" : "office"}</option>
            {(batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchNo} — {b.counts.unassigned} blank{b.note ? ` · ${b.note}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <p className="-mt-2 text-xs text-gray-500">
          Pick a batch from “Create QR's” if its stickers are already printed for this {org.type === "school" ? "school" : "office"}; the QRs are given out in
          order. Otherwise new QRs are generated, and you print them on the ID cards.
        </p>
        {groups.length ? (
          <Field label={`Only one ${L.group.toLowerCase()}`} hint="(optional)">
            <select className={`${inputCls} w-full`} value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">All</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </div>
    </Modal>
  );
}

// ==================== Page ====================

export default function SecurityAdminOrgDetail() {
  const { id } = useParams();
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [group, setGroup] = useState("");
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("active");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(null); // { type, member? }
  const [busy, setBusy] = useState("");

  const loadOrg = useCallback(() => securityAdminApi.org(id).then(setOrg).catch((e) => toast.error(adminErrorMessage(e))), [id]);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      setMembers(
        await securityAdminApi.orgMembers(id, {
          page,
          limit: LIMIT,
          group: group || undefined,
          qr: qr || undefined,
          status,
          search: query || undefined,
        }),
      );
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id, page, group, qr, status, query]);

  useEffect(() => {
    loadOrg();
  }, [loadOrg]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const refresh = () => {
    loadOrg();
    loadMembers();
  };

  const printCards = async (extra = {}) => {
    setBusy("cards");
    try {
      const params = { group: group || undefined, ...extra };
      await securityAdminApi.downloadOrgCards(id, params, `id-cards${params.group ? `-${params.group}` : ""}.pdf`);
    } catch (e) {
      // A blob error body has to be read before its message can be shown.
      let message = adminErrorMessage(e, "Could not make the cards");
      try {
        message = JSON.parse(await e?.response?.data?.text())?.message || message;
      } catch {
        /* not JSON */
      }
      toast.error(message);
    } finally {
      setBusy("");
    }
  };

  const reissue = async (m) => {
    if (!window.confirm(`Issue a new QR for ${m.name}? The old card stops working at once — print a new card.`)) return;
    setBusy(`re:${m.id}`);
    try {
      const r = await securityAdminApi.reissueOrgQr(id, m.id);
      toast.success(`New QR ${r.displayCode} issued`);
      loadMembers();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const toggleStatus = async (m) => {
    const next = m.status === "active" ? "inactive" : "active";
    if (next === "inactive" && !window.confirm(`Mark ${m.name} as left? Their card QR stops working until they are made active again.`)) return;
    setBusy(`st:${m.id}`);
    try {
      await securityAdminApi.updateOrgMember(id, m.id, { status: next });
      toast.success(next === "active" ? `${m.name} is active again` : `${m.name} marked as left`);
      refresh();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  if (!org) {
    return (
      <AdminPage>
        <div className="h-24 animate-pulse rounded-2xl bg-gray-100" />
        <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
      </AdminPage>
    );
  }

  const L = labelsFor(org.type);
  const columns = [
    {
      key: "name",
      label: "Name",
      render: (m) => (
        <div className="flex items-center gap-3">
          {m.photoUrl ? (
            <img src={m.photoUrl} alt="" className="h-9 w-9 rounded-lg object-cover" />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-xs font-bold text-gray-500">
              {m.name
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0])
                .join("")
                .toUpperCase()}
            </span>
          )}
          <div>
            <p className="font-semibold text-gray-900">{m.name}</p>
            <p className="text-xs text-gray-500">
              {KIND_LABEL[m.kind]}
              {m.idNo ? ` · ${m.idNo}` : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "group",
      label: `${L.group} / ${L.subGroup}`,
      render: (m) => <span className="text-sm">{[m.group, m.subGroup].filter(Boolean).join(" - ") || "—"}</span>,
    },
    {
      key: "people",
      label: L.people,
      render: (m) =>
        m.guardians.length ? (
          <div className="text-xs">
            {m.guardians.slice(0, 2).map((g, i) => (
              <p key={i}>
                {g.name} <span className="text-gray-500">· {g.phone}</span>
              </p>
            ))}
          </div>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      key: "qr",
      label: "ID-card QR",
      render: (m) =>
        m.tag ? (
          <div>
            <a href={m.tag.url} target="_blank" rel="noreferrer" className="font-mono text-[12px] font-semibold tracking-wider text-gray-900 underline-offset-2 hover:underline">
              {m.tag.displayCode}
            </a>
            <p className="mt-0.5 flex items-center gap-1">
              <Badge tone={TAG_TONE[m.tag.status] || "gray"}>{m.tag.status === "active" ? "Working" : m.tag.status === "paused" ? "Paused" : "Revoked"}</Badge>
              <span className="text-[11px] text-gray-500">{m.tag.scanCount} scans</span>
            </p>
          </div>
        ) : (
          <Badge tone="amber">No QR yet</Badge>
        ),
    },
    {
      key: "actions",
      label: "",
      className: "text-right",
      render: (m) => (
        <div className="flex justify-end gap-1.5">
          <button type="button" className={`${btnOutline} h-8 px-2`} onClick={() => setModal({ type: "member", member: m })} aria-label={`Edit ${m.name}`} title="Edit">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {m.tag ? (
            <>
              <button type="button" className={`${btnOutline} h-8 px-2`} disabled={busy === "cards"} onClick={() => printCards({ ids: m.id, group: undefined })} title="Print this card">
                <FileText className="h-3.5 w-3.5" />
              </button>
              <button type="button" className={`${btnOutline} h-8 px-2`} disabled={busy === `re:${m.id}`} onClick={() => reissue(m)} title="Card lost — issue a new QR">
                {busy === `re:${m.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              </button>
            </>
          ) : null}
          <button
            type="button"
            className={`${btnOutline} h-8 px-2.5 text-xs ${m.status === "active" ? "text-rose-700" : ""}`}
            disabled={busy === `st:${m.id}`}
            onClick={() => toggleStatus(m)}
          >
            {m.status === "active" ? "Left" : "Make active"}
          </button>
        </div>
      ),
    },
  ];

  return (
    <AdminPage>
      <Link to="/admin/security/orgs" className="inline-flex items-center gap-1 text-sm font-semibold text-gray-600 hover:text-gray-900">
        <ArrowLeft className="h-4 w-4" /> Schools & offices
      </Link>
      <AdminHeader
        title={
          <span className="flex items-center gap-3">
            {org.logoUrl ? <img src={org.logoUrl} alt="" className="h-10 w-10 rounded-xl object-cover" /> : null}
            {org.name}
          </span>
        }
        subtitle={`${ORG_TYPE_LABEL[org.type]} · ${org.orgNo}${org.phone ? ` · ${org.phone}` : " · no phone yet"}${org.status === "inactive" ? " · INACTIVE" : ""}`}
        onRefresh={refresh}
        refreshing={loading}
        actions={
          <button type="button" className={btnOutline} onClick={() => setModal({ type: "org" })}>
            <Pencil className="h-4 w-4" /> Edit
          </button>
        }
      />

      {!org.phone ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Add the {org.type === "school" ? "school" : "reception"} phone number — it is the “Call” button people see when they scan a card.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={L.members} value={org.counts.members} icon={org.type === "school" ? GraduationCap : Building2} />
        <Stat label="With QR" value={org.counts.withQr} icon={QrCode} tone="green" />
        <Stat label="Without QR" value={org.counts.withoutQr} icon={QrCode} tone={org.counts.withoutQr ? "gold" : "default"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={() => setModal({ type: "import" })}>
              <Upload className="h-4 w-4" /> Upload sheet
            </button>
            <button type="button" className={btnOutline} onClick={() => setModal({ type: "member" })}>
              <UserPlus className="h-4 w-4" /> Add one
            </button>
            <button type="button" className={btnOutline} disabled={!org.counts.withoutQr} onClick={() => setModal({ type: "issue" })}>
              <QrCode className="h-4 w-4" /> Issue QRs{org.counts.withoutQr ? ` (${org.counts.withoutQr})` : ""}
            </button>
            <button type="button" className={btnOutline} disabled={!org.counts.withQr || busy === "cards"} onClick={() => printCards()}>
              {busy === "cards" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />} Print ID cards{group ? ` (${L.group} ${group})` : ""}
            </button>
          </div>

          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQuery(search.trim());
            }}
          >
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input className={`${inputCls} w-full pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Name, ${L.idNo.toLowerCase()} or phone`} />
            </div>
            <select className={inputCls} value={group} onChange={(e) => (setPage(1), setGroup(e.target.value))} aria-label={L.group}>
              <option value="">All {L.groups}</option>
              {org.groups.map((g) => (
                <option key={g} value={g}>
                  {L.group} {g}
                </option>
              ))}
            </select>
            <select className={inputCls} value={qr} onChange={(e) => (setPage(1), setQr(e.target.value))} aria-label="QR">
              <option value="">With or without QR</option>
              <option value="with">With QR</option>
              <option value="without">Without QR</option>
            </select>
            <select className={inputCls} value={status} onChange={(e) => (setPage(1), setStatus(e.target.value))} aria-label="Status">
              <option value="active">Current</option>
              <option value="inactive">Left</option>
            </select>
          </form>

          <Table
            columns={columns}
            rows={members?.members || []}
            loading={loading && !members}
            empty={org.counts.members ? "No one matches." : `No ${L.members.toLowerCase()} yet. Upload the ${org.type === "school" ? "school's" : "company's"} sheet to start.`}
          />
          <Pager page={page} total={members?.total} limit={LIMIT} onPage={setPage} />
        </div>

        <div className="space-y-5">
          <StaffPanel org={org} onSaved={setOrg} />
        </div>
      </div>

      {modal?.type === "org" ? <EditOrg org={org} onClose={() => setModal(null)} onSaved={(o) => (setOrg(o), setModal(null))} /> : null}
      {modal?.type === "member" ? (
        <MemberForm org={org} member={modal.member} onClose={() => setModal(null)} onSaved={() => (setModal(null), refresh())} />
      ) : null}
      {modal?.type === "import" ? <ImportMembers org={org} onClose={() => setModal(null)} onDone={refresh} /> : null}
      {modal?.type === "issue" ? <IssueQrs org={org} groups={org.groups} onClose={() => setModal(null)} onDone={() => (setModal(null), refresh())} /> : null}
    </AdminPage>
  );
}
