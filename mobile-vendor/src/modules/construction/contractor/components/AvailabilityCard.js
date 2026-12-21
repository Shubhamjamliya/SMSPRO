import { Button, Div, P, Section, Span } from "@/dom/elements";
import { useEffect, useState } from "react";
import { toast } from "@/dom/toast";
import { HardHat, Power, ShieldCheck } from "@/dom/lucide";
import contractorApi from "@/modules/construction/contractor/services/contractorApi";

function Switch({ icon: Icon, title, label, on, disabled, onChange }) {
  return (
    <Button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-w-0 flex-col items-center gap-1.5 px-1 py-3 disabled:opacity-50"
    >
      <Span className={`flex items-center gap-1.5 text-[12px] font-bold ${on ? "text-slate-900" : "text-slate-400"}`}>
        <Icon className={`h-4 w-4 shrink-0 ${on ? "text-emerald-600" : ""}`} />
        <Span className="truncate">{title}</Span>
      </Span>
      <Span className={`relative h-6 w-11 rounded-full transition-colors ${on ? "bg-emerald-500" : "bg-slate-300"}`}>
        <Span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
      </Span>
    </Button>
  );
}

/** Online or offline, and the one kind of new work to receive. */
export default function AvailabilityCard({ contractor, onChanged }) {
  const [saving, setSaving] = useState(false);

  // The stored sign-in copy can be old, so read the current switches once.
  useEffect(() => {
    let alive = true;
    contractorApi.getMe().then((me) => alive && me && onChanged(me)).catch(() => {});
    return () => { alive = false; };
  }, [onChanged]);

  const online = contractor?.isOnline !== false;
  const mode = contractor?.workMode === "amc" ? "amc" : "construction";

  const save = async (body, message) => {
    setSaving(true);
    try {
      onChanged(await contractorApi.setAvailability(body));
      toast.success(message);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not save that");
    } finally {
      setSaving(false);
    }
  };

  // Turning a kind of work on switches the other off; turning the active one off goes offline.
  const work = (key, name) => (v) => (v
    ? save({ isOnline: true, workMode: key }, `You will now get ${name} jobs`)
    : save({ isOnline: false }, "You are offline"));

  return (
    <Section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <Div className="grid grid-cols-3 divide-x divide-slate-100">
        <Switch
          icon={Power}
          title={online ? "Online" : "Offline"}
          label="Online"
          on={online}
          disabled={saving}
          onChange={(v) => save({ isOnline: v }, v ? "You are online" : "You are offline")}
        />
        <Switch icon={HardHat} title="Construction" label="Work as Construction" on={online && mode === "construction"} disabled={saving} onChange={work("construction", "Construction")} />
        <Switch icon={ShieldCheck} title="AMC" label="Work as AMC" on={online && mode === "amc"} disabled={saving} onChange={work("amc", "AMC")} />
      </Div>
      <P className={`border-t border-slate-100 px-3 py-1.5 text-center text-[11px] font-medium ${online ? "text-slate-400" : "text-amber-700"}`}>
        {online ? `You get new ${mode === "amc" ? "AMC" : "Construction"} jobs` : "You are offline — no new jobs will reach you"}
      </P>
    </Section>
  );
}
