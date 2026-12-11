import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { BriefcaseBusiness, Check, Loader2, Plus } from "lucide-react";
import FormPageShell from "@/shared/components/admin/FormPageShell";
import FormSection from "@/shared/components/admin/FormSection";
import FormField, { formInputClass } from "@/shared/components/admin/FormField";
import { fieldOpsApi } from "@/modules/construction/admin/services/fieldOpsApi";
import BaseLocationField from "@/modules/construction/shared/BaseLocationField";
import amcAdminApi from "../services/amcAdminApi";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
const LIST = "/admin/amc/contractors";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF6A00] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e65f00] disabled:opacity-50";
const secondary = "rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

const BUSINESS_TYPES = [
  ["individual", "Individual"],
  ["proprietorship", "Proprietorship"],
  ["partnership", "Partnership"],
  ["llp", "LLP"],
  ["pvt_ltd", "Private Limited"],
  ["other", "Other"],
];

const profileOf = (c) => ({
  businessName: c.businessName || "",
  ownerName: c.ownerName || "",
  phone: c.phone || "",
  email: c.email || "",
  businessType: c.businessType || "individual",
  yearsExperience: String(c.yearsExperience ?? 0),
  travelRadiusKm: c.travelRadiusKm == null ? "" : String(c.travelRadiusKm),
  about: c.about || "",
});

const sameList = (a, b) => a.length === b.length && a.every((v) => b.includes(v));

const toggled = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

function Tick({ on, onClick, title, hint }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
        on ? "border-[#FF6A00] bg-orange-50" : "border-slate-200 bg-white hover:bg-slate-50"
      }`}
    >
      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-[#FF6A00] bg-[#FF6A00] text-white" : "border-slate-300"}`}>
        {on ? <Check className="h-3 w-3" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-800">{title}</span>
        {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
      </span>
    </button>
  );
}

/** Make a profession without leaving the page, so the ticks already made here are not lost. */
function NewProfession({ api, services, onCreated, onCancel }) {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState([]);
  const [saving, setSaving] = useState(false);

  const create = async () => {
    if (!name.trim()) return toast.error("Give the profession a name");
    if (!picked.length) return toast.error("Tick at least one service it covers");
    setSaving(true);
    try {
      const row = await api.createProfession({ name: name.trim(), icon: "wrench", status: "active", amcSubcategories: picked });
      toast.success("Profession created");
      onCreated(row);
    } catch (error) {
      toast.error(errorMessage(error, "Could not create the profession"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={120}
        placeholder="Profession name, e.g. RO technician"
        aria-label="Profession name"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#FF6A00] sm:max-w-sm"
      />
      <p className="text-xs font-semibold text-slate-600">Which services can this profession do?</p>
      <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
        {services.map((s) => (
          <Tick key={s._id} on={picked.includes(s._id)} onClick={() => setPicked((p) => toggled(p, s._id))} title={s.name} hint={s.category} />
        ))}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={create} disabled={saving} className={primary}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Create and tick it
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className={secondary}>Cancel</button>
      </div>
    </div>
  );
}

/** Edit one contractor: their profile, which zones they cover, what they can do, and where they work from. */
export default function ContractorAssign() {
  const { id } = useParams();
  const navigate = useNavigate();
  const api = useMemo(() => fieldOpsApi("amc"), []);

  const [contractor, setContractor] = useState(null);
  const [zones, setZones] = useState([]);
  const [professions, setProfessions] = useState([]);
  const [services, setServices] = useState([]);
  const [pickedZones, setPickedZones] = useState([]);
  const [pickedProfessions, setPickedProfessions] = useState([]);
  const [location, setLocation] = useState(null);
  const [profile, setProfile] = useState(null);
  // What was ticked when the page opened, so only real changes are sent.
  const [initial, setInitial] = useState({ zones: [], professions: [] });
  const [locationChanged, setLocationChanged] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      amcAdminApi.getContractor(id),
      api.listZones({ limit: 200, status: "active" }),
      api.listProfessions({ limit: 200, status: "active" }),
      api.listAmcServices(),
    ])
      .then(([c, z, p, s]) => {
        if (!alive) return;
        const row = c.contractor;
        const zoneList = z?.zones || [];
        const professionList = p?.professions || [];
        setContractor(row);
        setZones(zoneList);
        setProfessions(professionList);
        setServices((s || []).map((x) => ({ _id: String(x._id), name: x.name, category: x.categoryId?.name || "" })));
        // A switched-off zone or profession has no tick box, so it is not carried over.
        const known = (list, ids) => (ids || []).filter((v) => list.some((x) => String(x._id) === v));
        const startZones = known(zoneList, row.zones);
        const startProfessions = known(professionList, row.professions);
        setPickedZones(startZones);
        setPickedProfessions(startProfessions);
        setInitial({ zones: startZones, professions: startProfessions });
        setProfile(profileOf(row));
        setLocation(row.baseLocation || null);
      })
      .catch((error) => {
        if (!alive) return;
        toast.error(errorMessage(error, "Could not load the contractor"));
        navigate(LIST, { replace: true });
      });
    return () => { alive = false; };
  }, [api, id, navigate]);

  const serviceName = useMemo(() => Object.fromEntries(services.map((s) => [s._id, s.name])), [services]);
  const coveredBy = (profession) =>
    (profession.amcSubcategories || []).map((s) => serviceName[String(s?._id || s)]).filter(Boolean);
  const willGet = [...new Set(professions.filter((p) => pickedProfessions.includes(String(p._id))).flatMap(coveredBy))];

  const setField = (key) => (e) => setProfile((p) => ({ ...p, [key]: e.target.value }));

  const save = async () => {
    const before = profileOf(contractor);
    const changes = Object.fromEntries(Object.entries(profile).filter(([key, value]) => value.trim() !== before[key].trim()));
    if ("businessName" in changes && !changes.businessName.trim()) return toast.error("Business name is required");
    if ("ownerName" in changes && !changes.ownerName.trim()) return toast.error("Owner's name is required");
    if ("phone" in changes && !/^\d{10}$/.test(changes.phone.trim())) return toast.error("Enter a 10-digit phone number");
    if (locationChanged) {
      if (!location || location.lat == null) return toast.error("Pin the location on the map");
      if (!String(location.address || "").trim()) return toast.error("Add the address");
    }
    setSaving(true);
    try {
      if (Object.keys(changes).length) await amcAdminApi.updateContractor(id, changes);
      if (!sameList(pickedZones, initial.zones) || !sameList(pickedProfessions, initial.professions)) {
        await api.updateContractorCoverage(id, { professions: pickedProfessions, zones: pickedZones });
      }
      if (locationChanged) await amcAdminApi.setContractorLocation(id, location);
      toast.success("Saved");
      navigate(LIST);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  if (!contractor) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <FormPageShell
      icon={<BriefcaseBusiness className="h-5 w-5" />}
      iconClassName="bg-[#FF6A00]"
      title={contractor.businessName || contractor.ownerName || "Contractor"}
      description={[contractor.ownerName, contractor.phone, contractor.contractorCode].filter(Boolean).join(" · ")}
      onBack={() => navigate(LIST)}
    >
      <FormSection title="Profile" description="The contractor's own details.">
        <FormField label="Business name" required>
          <input className={formInputClass} value={profile.businessName} onChange={setField("businessName")} maxLength={150} />
        </FormField>
        <FormField label="Owner's name" required>
          <input className={formInputClass} value={profile.ownerName} onChange={setField("ownerName")} maxLength={120} />
        </FormField>
        <FormField label="Phone" required>
          <input className={formInputClass} value={profile.phone} onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value.replace(/\D/g, "").slice(0, 10) }))} inputMode="numeric" />
          {profile.phone !== (contractor.phone || "") ? (
            <p className="mt-1 text-xs text-amber-700">They will sign in with this new number from now on.</p>
          ) : null}
        </FormField>
        <FormField label="Email">
          <input className={formInputClass} type="email" value={profile.email} onChange={setField("email")} maxLength={150} />
        </FormField>
        <FormField label="Business type">
          <select className={formInputClass} value={profile.businessType} onChange={setField("businessType")}>
            {BUSINESS_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </FormField>
        <FormField label="Experience (years)">
          <input className={formInputClass} type="number" min={0} max={100} value={profile.yearsExperience} onChange={setField("yearsExperience")} />
        </FormField>
        <FormField label="Travels up to (km)">
          <input className={formInputClass} type="number" min={1} max={1000} value={profile.travelRadiusKm} onChange={setField("travelRadiusKm")} placeholder="Empty = office range" />
        </FormField>
        <div className="md:col-span-2">
          <FormField label="About">
            <textarea className={formInputClass} rows={3} maxLength={2000} value={profile.about} onChange={setField("about")} />
          </FormField>
        </div>
      </FormSection>

      <FormSection
        title="Zones"
        description="Tick every area this contractor works in. Jobs come only from these zones."
        bodyClassName="block md:block"
      >
        {zones.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {zones.map((z) => (
              <Tick key={z._id} on={pickedZones.includes(String(z._id))} onClick={() => setPickedZones((l) => toggled(l, String(z._id)))} title={z.name} hint={z.city} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            No zone yet. <button type="button" className="font-semibold text-[#FF6A00] hover:underline" onClick={() => navigate("/admin/amc/zones/new")}>Create a zone</button>
          </p>
        )}
        {!pickedZones.length ? (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            With no zone they get no AMC job. If their location below falls inside a zone, that zone is picked up automatically.
          </p>
        ) : null}
      </FormSection>

      <FormSection
        title="Professions"
        description="What this contractor can do. A job reaches them only if one of their professions covers that service."
        bodyClassName="block md:block space-y-3"
        actions={!adding ? (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF6A00] hover:underline">
            <Plus className="h-4 w-4" /> New profession
          </button>
        ) : null}
      >
        {adding ? (
          <NewProfession
            api={api}
            services={services}
            onCancel={() => setAdding(false)}
            onCreated={(row) => {
              setProfessions((l) => [...l, row]);
              setPickedProfessions((l) => [...l, String(row._id)]);
              setAdding(false);
            }}
          />
        ) : null}
        {professions.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {professions.map((p) => (
              <Tick
                key={p._id}
                on={pickedProfessions.includes(String(p._id))}
                onClick={() => setPickedProfessions((l) => toggled(l, String(p._id)))}
                title={p.name}
                hint={coveredBy(p).join(", ") || "Covers no AMC service"}
              />
            ))}
          </div>
        ) : !adding ? (
          <p className="text-sm text-slate-500">No profession yet. Use “New profession” to make the first one.</p>
        ) : null}
        {willGet.length ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <b>Will get jobs for:</b> {willGet.join(", ")}
          </p>
        ) : (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">With nothing here they get no AMC job.</p>
        )}
      </FormSection>

      <FormSection
        title="Base location"
        description="Where they start from. Site-visit bookings are sent by distance from this pin."
        bodyClassName="block md:block"
      >
        <BaseLocationField
          value={location}
          onChange={(value) => { setLocation(value); setLocationChanged(true); }}
          disabled={saving}
        />
      </FormSection>

      <div className="flex justify-end gap-3">
        <button type="button" onClick={() => navigate(LIST)} disabled={saving} className={secondary}>Cancel</button>
        <button type="button" onClick={save} disabled={saving || adding} className={primary}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save
        </button>
      </div>
    </FormPageShell>
  );
}
