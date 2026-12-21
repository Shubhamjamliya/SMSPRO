// Web contractor Dashboard, Earnings, TrustScore, Profile, Status and the notification bell.
import { useCallback, useState } from "react";
import { Alert, Switch, View } from "react-native";
import { router } from "expo-router";
import {
  Bell, Briefcase, ChevronRight, ClipboardList, HardHat, IndianRupee, LogOut, ShieldCheck, User, Wrench,
} from "lucide-react-native";
import {
  Card, Chips, Divider, EmptyState, Field, KeyValue, ListRow, Loader, Page, PrimaryButton, Section, SLATE, Stat, StatusPill, Text, formatDate, rupees, useAction, useLoad,
} from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import c from "../../api/contractor";

function Availability({ me, onChanged }) {
  const [busy, run] = useAction();
  const online = me?.isOnline !== false;
  const mode = me?.workMode === "amc" ? "amc" : "construction";
  const save = (body, msg) => run(async () => onChanged(await c.setAvailability(body)), { success: msg });
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800" }}>{online ? "You're online" : "You're offline"}</Text>
          <Text style={{ fontSize: 12, color: SLATE[500] }}>{online ? "New work can reach you." : "You won't get new requests."}</Text>
        </View>
        <Switch value={online} disabled={busy} onValueChange={(v) => save({ isOnline: v }, v ? "You're online." : "You're offline.")} />
      </View>
      <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginTop: 12, marginBottom: 6 }}>New work to receive</Text>
      <Chips value={mode} onChange={(v) => v !== mode && save({ workMode: v }, "Work type updated.")} options={[{ value: "construction", label: "Construction" }, { value: "amc", label: "AMC maintenance" }]} />
    </Card>
  );
}

export function ContractorDashboardScreen() {
  const { user, setUser } = useAuth();
  const onMe = useCallback((me) => me && setUser(me), [setUser]);
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [me, earnings, requests, projects, score] = await Promise.all([
      c.getMe().catch(() => null),
      c.getEarnings().catch(() => null),
      c.listPackageRequests({ page: 1, limit: 5 }).catch(() => ({ rows: [] })),
      c.listProjects({ page: 1, limit: 5 }).catch(() => []),
      c.getMyScore().catch(() => null),
    ]);
    if (me) setUser(me);
    return { earnings, requests: requests.rows, projects, score };
  });
  const s = data?.earnings?.summary || {};

  return (
    <Page
      title={user?.businessName || "Contractor"}
      subtitle={[user?.ownerName, user?.contractorCode].filter(Boolean).join(" · ")}
      refreshing={refreshing}
      onRefresh={refresh}
      right={<Bell size={22} color={SLATE[900]} onPress={() => router.push("/contractor/notifications")} />}
    >
      <Availability me={user} onChanged={onMe} />
      {loading && !data ? <Loader /> : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
            <Stat label="Wallet" value={rupees(s.walletBalance)} />
            <Stat label="Total earned" value={rupees(s.totalEarned)} />
            <Stat label="Awaiting approval" value={rupees(s.awaitingApproval)} />
            <Stat label="Trust score" value={data?.score?.score != null ? String(data.score.score) : "-"} />
          </View>
          <Section title="Open site visits" action={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={() => router.push("/contractor/package-requests")}>See all</Text>}>
            {data.requests.length ? (
              <View style={{ gap: 10 }}>
                {data.requests.map((r) => (
                  <ListRow key={r._id || r.id} title={r.package?.name || "Site visit"} subtitle={[r.site?.area, r.site?.city].filter(Boolean).join(", ")} onPress={() => router.push(`/contractor/package-requests/${r._id || r.id}`)} />
                ))}
              </View>
            ) : <EmptyState title="No open requests" />}
          </Section>
          <Section title="Active projects" action={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={() => router.push("/contractor/projects")}>See all</Text>}>
            {data.projects.length ? (
              <View style={{ gap: 10 }}>
                {data.projects.map((p) => (
                  <ListRow key={p._id || p.id} title={p.title || p.projectNumber} subtitle={rupees(p.agreedValue)} badges={<StatusPill status={p.status} />} onPress={() => router.push(`/contractor/projects/${p._id || p.id}`)} />
                ))}
              </View>
            ) : <EmptyState title="No projects yet" />}
          </Section>
        </>
      )}
    </Page>
  );
}

export function ContractorEarningsScreen() {
  const [tab, setTab] = useState("paid");
  const { data, loading, refreshing, refresh } = useLoad(() => c.getEarnings());
  const s = data?.summary || {};
  const rows = { paid: data?.paid, toBePaid: data?.toBePaid, awaiting: data?.awaiting, fees: data?.siteVisitFees }[tab] || [];
  return (
    <Page title="Earnings" backTo="/contractor/more" refreshing={refreshing} onRefresh={refresh}>
      {loading && !data ? <Loader /> : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label="Wallet" value={rupees(s.walletBalance)} />
            <Stat label="Total earned" value={rupees(s.totalEarned)} />
            <Stat label="To be paid" value={rupees(s.toBePaid)} />
            <Stat label="Held on projects" value={rupees(s.heldAgainstYourProjects)} />
          </View>
          <Card style={{ marginTop: 12 }}>
            <KeyValue label="Awaiting customer approval" value={rupees(s.awaitingApproval)} />
            <KeyValue label="Retention held" value={rupees(s.retentionHeld)} />
            <KeyValue label="Commission paid" value={rupees(s.commissionPaid)} />
            <KeyValue label="Site-visit fees paid" value={rupees(s.siteVisitFeesPaid)} />
            <KeyValue label="Site-visit fees refunded" value={rupees(s.siteVisitFeesRefunded)} />
          </Card>
          <Chips style={{ marginTop: 14 }} value={tab} onChange={setTab} options={[{ value: "paid", label: "Paid" }, { value: "toBePaid", label: "To be paid" }, { value: "awaiting", label: "Awaiting" }, { value: "fees", label: "Visit fees" }]} />
          <View style={{ gap: 10, marginTop: 12 }}>
            {rows.length === 0 ? <EmptyState title="Nothing here yet" /> : rows.map((p, i) => (
              <Card key={p.reference || p.projectId || i}>
                <Text style={{ fontWeight: "700" }}>{tab === "fees" ? p.packageName : p.name || p.title || p.projectTitle}</Text>
                <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>
                  {tab === "fees"
                    ? [p.customerName, formatDate(p.chargedAt), p.refundedAt ? "refunded" : p.cancelled ? "cancelled" : ""].filter(Boolean).join(" · ")
                    : [p.projectNumber, formatDate(p.paidAt || p.approvedAt || p.submittedAt)].filter(Boolean).join(" · ")}
                </Text>
                <Divider />
                {tab === "fees" ? <KeyValue label="Fee" value={rupees(p.amount)} strong /> : (
                  <>
                    {p.gross != null ? <KeyValue label="Stage value" value={rupees(p.gross)} /> : null}
                    {p.commission ? <KeyValue label="Commission" value={`- ${rupees(p.commission)}`} /> : null}
                    {p.retained ? <KeyValue label="Retention" value={`- ${rupees(p.retained)}`} /> : null}
                    <KeyValue label="You get" value={rupees(p.net ?? p.earned)} strong />
                  </>
                )}
              </Card>
            ))}
          </View>
        </>
      )}
    </Page>
  );
}

export function ContractorScoreScreen() {
  const { data: s, loading, refreshing, refresh } = useLoad(() => c.getMyScore());
  return (
    <Page title="Trust score" backTo="/contractor/more" refreshing={refreshing} onRefresh={refresh}>
      {loading && !s ? <Loader /> : !s ? <EmptyState title="No score yet" detail="Your score appears after your first jobs." /> : (
        <>
          <Card>
            <Text style={{ fontSize: 40, fontWeight: "800" }}>{s.score}</Text>
            <Text style={{ color: SLATE[600], textTransform: "capitalize" }}>{s.band}{s.isProvisional ? " · provisional" : ""}{s.previousScore != null ? ` · was ${s.previousScore}` : ""}</Text>
            {s.calculatedAt ? <Text style={{ fontSize: 11, color: SLATE[400], marginTop: 4 }}>Updated {formatDate(s.calculatedAt, true)}</Text> : null}
            {s.stats ? (
              <>
                <Divider />
                {s.stats.averageRating != null ? <KeyValue label="Average rating" value={String(s.stats.averageRating)} /> : null}
                {s.stats.medianResponseHours != null ? <KeyValue label="Median response" value={`${s.stats.medianResponseHours} h`} /> : null}
              </>
            ) : null}
          </Card>
          {s.components?.length ? (
            <Section title="Breakdown">
              <Card>{s.components.map((x, i) => <KeyValue key={x.key || x.label || i} label={`${x.label || x.name || x.key} (${x.weight}%)`} value={String(x.value)} />)}</Card>
            </Section>
          ) : null}
          {s.improvements?.length ? (
            <Section title="How to improve">
              <View style={{ gap: 10 }}>
                {s.improvements.slice(0, 5).map((m, i) => (
                  <Card key={m.area || i}>
                    <Text style={{ fontWeight: "700" }}>{m.area}{m.pointsAvailable ? ` · +${m.pointsAvailable}` : ""}</Text>
                    {m.detail ? <Text style={{ color: SLATE[600], marginTop: 4 }}>{m.detail}</Text> : null}
                  </Card>
                ))}
              </View>
            </Section>
          ) : null}
        </>
      )}
    </Page>
  );
}

export function ContractorNotificationsScreen() {
  const [busy, run] = useAction();
  const { data, setData, loading, refreshing, refresh } = useLoad(() => c.getNotifications());
  const list = data?.notifications || [];
  const read = (n) => !n.isRead && c.markNotificationsRead(n.id).then(setData).catch(() => {});
  return (
    <Page
      title="Notifications"
      backTo="/contractor"
      refreshing={refreshing}
      onRefresh={refresh}
      right={<Text style={{ fontWeight: "700", color: SLATE[600] }} onPress={() => run(async () => setData(await c.markNotificationsRead()))}>Read all</Text>}
    >
      <View style={{ gap: 10 }}>
        {loading && !data ? <Loader /> : list.length === 0 ? <EmptyState icon={Bell} title="No notifications" /> : list.map((n) => (
          <Card key={n.id} onPress={() => read(n)} style={!n.isRead ? { borderColor: "#FCD34D", backgroundColor: "#FFFBEB" } : null}>
            <Text style={{ fontWeight: "700" }}>{n.title}</Text>
            {n.message ? <Text style={{ color: SLATE[600], marginTop: 4 }}>{n.message}</Text> : null}
            <Text style={{ fontSize: 11, color: SLATE[400], marginTop: 6 }}>{formatDate(n.createdAt, true)}</Text>
          </Card>
        ))}
        {list.length ? <PrimaryButton title="Clear all" variant="outline" disabled={busy} onPress={() => run(async () => setData(await c.clearNotifications()))} /> : null}
      </View>
    </Page>
  );
}

export function ContractorProfileScreen() {
  const { setUser } = useAuth();
  const { data, loading, reload } = useLoad(async () => {
    const [me, docs] = await Promise.all([c.getMe(), c.listDocuments().catch(() => [])]);
    if (me) setUser(me);
    return { me, docs };
  });
  const [f, setF] = useState(null);
  const [busy, run] = useAction();
  const me = data?.me;
  const form = f || (me ? {
    email: me.email || "",
    about: me.about || "",
    travelRadiusKm: me.travelRadiusKm != null ? String(me.travelRadiusKm) : "",
    projectSizeMin: me.projectSizeMin != null ? String(me.projectSizeMin) : "",
    projectSizeMax: me.projectSizeMax != null ? String(me.projectSizeMax) : "",
    maxConcurrentProjects: me.maxConcurrentProjects != null ? String(me.maxConcurrentProjects) : "",
  } : null);
  const set = (k, numeric) => (v) => setF({ ...form, [k]: numeric ? v.replace(/\D/g, "") : v });
  const nOrNull = (v) => (v === "" ? null : Number(v));
  const save = () =>
    run(async () => {
      const updated = await c.updateProfile({
        about: form.about,
        email: form.email,
        travelRadiusKm: nOrNull(form.travelRadiusKm),
        projectSizeMin: nOrNull(form.projectSizeMin),
        projectSizeMax: nOrNull(form.projectSizeMax),
        maxConcurrentProjects: nOrNull(form.maxConcurrentProjects),
      });
      if (updated) setUser(updated);
      setF(null);
      await reload();
    }, { success: "Profile saved." });

  return (
    <Page title="Profile" backTo="/contractor/more">
      {loading && !data ? <Loader /> : !me ? <EmptyState title="Could not load your profile" /> : (
        <>
          <Card>
            <Text style={{ fontWeight: "800", fontSize: 16 }}>{me.businessName}</Text>
            <Text style={{ color: SLATE[500] }}>{[me.ownerName, me.phone, me.contractorCode].filter(Boolean).join(" · ")}</Text>
            <KeyValue label="Trades" value={(me.trades || []).map((t) => t.name || t).join(", ") || "-"} />
            <KeyValue label="Experience" value={`${me.yearsExperience || 0} years`} />
            {me.baseLocation?.address ? <Text style={{ fontSize: 12, color: SLATE[600], marginTop: 6 }}>{me.baseLocation.address}</Text> : null}
          </Card>
          <Section title="Details">
            <Card>
              <Field label="Email" value={form.email} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" />
              <Field label="About your work" value={form.about} onChangeText={set("about")} multiline />
              <Field label="Travel radius (km)" value={form.travelRadiusKm} onChangeText={set("travelRadiusKm", true)} keyboardType="number-pad" />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Field label="Min project (₹)" value={form.projectSizeMin} onChangeText={set("projectSizeMin", true)} keyboardType="number-pad" style={{ flex: 1 }} />
                <Field label="Max project (₹)" value={form.projectSizeMax} onChangeText={set("projectSizeMax", true)} keyboardType="number-pad" style={{ flex: 1 }} />
              </View>
              <Field label="Projects at a time" value={form.maxConcurrentProjects} onChangeText={set("maxConcurrentProjects", true)} keyboardType="number-pad" />
              <PrimaryButton title="Save" loading={busy} onPress={save} />
            </Card>
          </Section>
          <Section title="Licences & documents">
            {data.docs.length ? (
              <View style={{ gap: 8 }}>
                {data.docs.map((d) => <ListRow key={d._id || d.id} title={d.label || d.type} subtitle={[d.documentNumber, d.expiresAt ? `expires ${formatDate(d.expiresAt)}` : ""].filter(Boolean).join(" · ")} badges={<StatusPill status={d.status || d.verificationStatus || "pending"} />} />)}
              </View>
            ) : <EmptyState title="No documents" />}
          </Section>
        </>
      )}
    </Page>
  );
}

export function ContractorStatusScreen() {
  const { user, setUser, signOut } = useAuth();
  const [busy, run] = useAction();
  const check = () =>
    run(async () => {
      const me = await c.getMe();
      if (me) setUser(me);
      const s = String(me?.status || "").toLowerCase();
      if (s === "approved") router.replace("/contractor");
      else if (s === "onboarding" || s === "rejected") router.replace("/contractor/register");
    });
  return (
    <Page title="Verification">
      <Card>
        <Text style={{ fontWeight: "800", fontSize: 18 }}>{"We're checking your details"}</Text>
        <Text style={{ color: SLATE[600], marginTop: 8 }}>
          {"The SMSPRO team verifies every contractor's licences before work is sent. We'll notify you once you're approved."}
        </Text>
        {user?.businessName ? <KeyValue label="Business" value={user.businessName} /> : null}
        <PrimaryButton title="Check status" loading={busy} onPress={check} style={{ marginTop: 14 }} />
        <PrimaryButton title="Log out" variant="outline" style={{ marginTop: 10 }} onPress={async () => { await signOut(); router.replace("/"); }} />
      </Card>
    </Page>
  );
}

const MENU = [
  { href: "/contractor/amc-jobs", label: "AMC jobs", icon: Wrench },
  { href: "/contractor/amc-visits", label: "AMC visits", icon: ClipboardList },
  { href: "/contractor/earnings", label: "Earnings", icon: IndianRupee },
  { href: "/contractor/score", label: "Trust score", icon: ShieldCheck },
  { href: "/contractor/notifications", label: "Notifications", icon: Bell },
  { href: "/contractor/profile", label: "Profile", icon: User },
  { href: "/contractor/projects", label: "Projects", icon: Briefcase },
  { href: "/contractor/package-requests", label: "Site visits", icon: HardHat },
];

export function ContractorMoreScreen() {
  const { user, signOut } = useAuth();
  const logout = () =>
    Alert.alert("Log out?", "", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: async () => { await signOut(); router.replace("/"); } },
    ]);
  return (
    <Page title="More" subtitle={user?.businessName}>
      <View style={{ gap: 10 }}>
        {MENU.map((m) => <ListRow key={m.href} icon={m.icon} title={m.label} onPress={() => router.push(m.href)} right={<ChevronRight size={18} color={SLATE[400]} />} />)}
        <ListRow icon={LogOut} title="Log out" onPress={logout} right={<ChevronRight size={18} color={SLATE[400]} />} />
      </View>
    </Page>
  );
}
