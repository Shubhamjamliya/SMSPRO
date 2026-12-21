// Web construction/user/pages/Home.jsx: the chooser (/construction) and its three section pages —
// End-to-End, Budget Friendly and Material Services.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ArrowLeft, ArrowRight, Building2, ChevronRight, CircleCheck, HardHat, House, Layers, Receipt, Search, ShieldCheck, SlidersHorizontal, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import constructionApi, { fullMoney } from "../../api/construction";
import BannerCarousel from "../../components/construction/BannerCarousel";
import { toDisplayPackage } from "../../components/construction/packageTheme";
import { Bones, ModuleHomePage, PAD, plural, S, SHADOW } from "../../components/construction/ui";
import { useLoad } from "../../components/kit";
import { withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { AppImage, Text, useScopedFont } from "../../components/ui";
import { goTo } from "../../navigation/back";

const SECTIONS = {
  "end-to-end": { path: "/construction/end-to-end", title: "End-to-End Service" },
  "budget-friendly": { path: "/construction/budget-friendly", title: "Budget Friendly Service" },
  materials: { path: "/construction/materials", title: "Material Services" },
};
const NOTIFICATIONS = "/construction/notifications";
const openPackage = (id) => router.push(`/construction/end-to-end/select-package${id ? `/${id}` : ""}`);
const matches = (q, fields) => !q || fields.some((f) => String(f || "").toLowerCase().includes(q));

const loadPackages = async () => (await constructionApi.getPackages()).map(toDisplayPackage);
const loadProjects = async () => (await constructionApi.listProjects({ limit: 3 })).rows;

const IconBox = ({ Icon, bg, color, size = 36, border }) => (
  <View style={[styles.iconBox, { width: size, height: size, backgroundColor: bg }, border && { borderWidth: 1, borderColor: border }]}>
    <Icon size={size === 32 ? 16 : 18} color={color} />
  </View>
);

// ---------- The chooser ----------

function SmallCard({ title, subtitle, footer, Icon, bg, color, foot, to }) {
  return (
    <Pressable onPress={() => router.push(to)} style={[styles.card, { flex: 1, padding: 14, justifyContent: "space-between" }]}>
      <View>
        <View style={styles.between}>
          <IconBox Icon={Icon} bg={bg} color={color} />
          <ChevronRight size={16} color={S[400]} />
        </View>
        <Text heading style={{ marginTop: 12, fontSize: 14, lineHeight: 17.5, fontWeight: "800", color: S[900] }}>{title}</Text>
        <Text style={{ marginTop: 4, fontSize: 11.5, lineHeight: 15.8, fontWeight: "500", color: S[500] }}>{subtitle}</Text>
      </View>
      <Text style={[styles.cardFoot, { marginTop: 12, paddingTop: 8, fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: foot }]}>{footer}</Text>
    </Pressable>
  );
}

function Chooser() {
  const { data: banners } = useLoad(() => constructionApi.getBanners(), [], { silent: true });
  const { data: packages } = useLoad(loadPackages, []);
  const { data: services } = useLoad(() => constructionApi.getBudgetServices(), []);
  const { data: projects } = useLoad(loadProjects, [], { silent: true });
  const popular = (packages || []).filter((p) => p.segment === "residential").slice(0, 4);

  return (
    <>
      <BannerCarousel banners={banners} />
      <View style={[styles.between, { alignItems: "flex-end", gap: 12 }]}>
        <View style={{ flexShrink: 1 }}>
          <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", letterSpacing: -0.5, color: S[900] }}>Construction</Text>
          <Text style={[styles.muted12, { marginTop: 2 }]}>Turnkey builds, site services & bulk materials</Text>
        </View>
        {projects?.length ? (
          <Pressable onPress={() => router.push("/construction/projects")} style={styles.active}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#00bc7d" }} />
            <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: "#007a55" }}>{projects.length} Active</Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable onPress={() => router.push(SECTIONS["end-to-end"].path)} style={[styles.card, { padding: 16 }]}>
        <View style={[styles.between, { alignItems: "flex-start" }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <IconBox Icon={HardHat} bg="#fffbeb" color="#bb4d00" />
            <View>
              <Text heading style={{ fontSize: 16, lineHeight: 20, fontWeight: "800", color: S[900] }}>End-to-End Service</Text>
              <Text style={styles.muted11}>Residential & Commercial</Text>
            </View>
          </View>
          <ChevronRight size={16} color={S[400]} style={{ marginTop: 4 }} />
        </View>
        <Text style={{ marginTop: 10, fontSize: 12, lineHeight: 16.5, fontWeight: "500", color: S[600] }}>Design, execution & milestone escrow from start to handover.</Text>
        <View style={[styles.between, styles.cardFoot, { marginTop: 12, paddingTop: 10 }]}>
          <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: S[600] }}>Full project management</Text>
          <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: "#bb4d00" }}>{packages?.length ? plural(packages.length, "package") : "Explore"}</Text>
        </View>
      </Pressable>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <SmallCard title="Budget Friendly" subtitle="Plaster, repairs & targeted jobs" footer={services?.length ? plural(services.length, "service") : "Book visit"} Icon={Receipt} bg="#ecfdf5" color="#009966" foot="#007a55" to={SECTIONS["budget-friendly"].path} />
        <SmallCard title="Material Services" subtitle="Cement, steel, tiles & sand" footer="Request quote" Icon={Layers} bg="#eff6ff" color="#155dfc" foot="#1447e6" to={SECTIONS.materials.path} />
      </View>

      {popular.length ? (
        <View style={{ gap: 10, paddingTop: 4 }}>
          <View style={styles.between}>
            <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "800", color: S[900] }}>Popular packages</Text>
            <Pressable hitSlop={8} onPress={() => router.push(SECTIONS["end-to-end"].path)} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#bb4d00" }}>See all</Text>
              <ChevronRight size={14} color="#bb4d00" />
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ gap: 10, paddingHorizontal: PAD, paddingBottom: 4 }}>
            {popular.map((p) => (
              <Pressable key={p.id} onPress={() => openPackage(p.id)} style={[styles.card, { width: 192, padding: 12 }]}>
                <View style={styles.between}>
                  <IconBox Icon={p.Icon} bg={p.theme.bg} color={p.theme.fg} size={32} />
                  <ChevronRight size={14} color={S[400]} />
                </View>
                <Text numberOfLines={1} style={{ marginTop: 10, fontSize: 14, lineHeight: 20, fontWeight: "800", color: S[900] }}>{p.name}</Text>
                {p.tagline ? <Text numberOfLines={1} style={[styles.muted11, { marginTop: 2 }]}>{p.tagline}</Text> : null}
                <Text style={[styles.cardFoot, { marginTop: 8, paddingTop: 8, fontSize: 12, lineHeight: 16, fontWeight: "900", color: S[900] }]}>
                  {p.price} <Text style={{ fontSize: 10.5, fontWeight: "600", color: S[500] }}>{p.unit}</Text>
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <Pressable onPress={() => router.push("/construction/material-requests")} style={[styles.card, styles.between, { paddingHorizontal: 14, paddingVertical: 12 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <IconBox Icon={Layers} bg={S[100]} color={S[700]} size={32} />
          <View>
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: S[900] }}>My Material Requests</Text>
            <Text style={styles.muted11}>Track material quotes & deliveries</Text>
          </View>
        </View>
        <ChevronRight size={16} color={S[400]} />
      </Pressable>
    </>
  );
}

export const ConstructionHomeScreen = withScreenRefresh(function ConstructionHomeScreen() {
  return (
    <ModuleHomePage path="/construction" notificationsPath={NOTIFICATIONS}>
      <Chooser />
    </ModuleHomePage>
  );
});

// ---------- Section pages ----------

function SearchStrip({ value, onChange }) {
  const font = useScopedFont("500");
  return (
    <View style={styles.strip}>
      <Search size={16} color={S[400]} style={{ position: "absolute", left: PAD + 14, zIndex: 1 }} />
      <TextInput value={value} onChangeText={onChange} placeholder="Search packages, villas, steel..." placeholderTextColor={S[400]} returnKeyType="search" style={[styles.search, font]} />
      {value ? (
        <Pressable accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChange("")} style={styles.clear}>
          <X size={12} color={S[500]} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The shared frame of the three sections. `children(query)` renders the section. */
export function SectionPage({ section, children, overlay, contentStyle, onRefresh, refreshing }) {
  const [query, setQuery] = useState("");
  const { path, title } = SECTIONS[section];
  return (
    <ModuleHomePage path={path} notificationsPath={NOTIFICATIONS} sticky={<SearchStrip value={query} onChange={setQuery} />} overlay={overlay} contentStyle={contentStyle} onRefresh={onRefresh} refreshing={refreshing}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => goTo("/construction")} style={styles.allServices}>
          <ArrowLeft size={14} color={S[700]} />
          <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: S[700] }}>All Services</Text>
        </Pressable>
        <Text style={{ fontSize: 12, fontWeight: "700", color: S[400] }}>/</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "900", color: S[900] }}>{title}</Text>
      </View>
      {children(query.trim().toLowerCase())}
    </ModuleHomePage>
  );
}

const CardButton = ({ title, color = S[900], onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.cardButton, { backgroundColor: color }, pressed && { opacity: 0.85 }]}>
    <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fff" }}>{title}</Text>
    <ArrowRight size={14} color="#fff" />
  </Pressable>
);

function PackageCard({ pkg }) {
  const commercial = pkg.segment === "commercial";
  const t = pkg.theme;
  const badge = pkg.popular && !commercial ? { bg: "#fffbeb", fg: "#973c00", line: "#fee685" } : { bg: t.bg, fg: t.badge, line: t.line };
  return (
    <View style={[styles.card, { padding: 14, borderColor: (!commercial && t.card) || S[200] }]}>
      <View style={[styles.between, { alignItems: "flex-start", gap: 10 }]}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <IconBox Icon={pkg.Icon} bg={commercial ? S[100] : t.bg} color={commercial ? S[700] : t.fg} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text heading numberOfLines={commercial ? 2 : 1} style={{ fontSize: 15, lineHeight: 18.75, fontWeight: "800", color: S[900] }}>{pkg.name}</Text>
            {pkg.tagline ? <Text numberOfLines={commercial ? 2 : 1} style={[styles.muted115, commercial && { marginTop: 2 }]}>{pkg.tagline}</Text> : null}
          </View>
        </View>
        {pkg.badge ? (
          <View style={[styles.badge, { backgroundColor: badge.bg, borderColor: badge.line }]}>
            <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: pkg.popular && !commercial ? "700" : "600", color: badge.fg }}>{pkg.badge}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ marginVertical: 10, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: S[100], flexDirection: "row", alignItems: "baseline", gap: 4 }}>
        <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "900", color: S[900] }}>{pkg.price}</Text>
        <Text style={styles.muted12}>{pkg.unit}</Text>
      </View>
      {commercial ? (
        pkg.description ? <Text style={{ fontSize: 12, lineHeight: 16.5, fontWeight: "500", color: S[600] }}>{pkg.description}</Text> : null
      ) : (
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, color: S[400] }}>{"WHAT'S INCLUDED"}</Text>
          {pkg.features.map((f, i) => <Feature key={i} text={f} color={t.check} />)}
        </View>
      )}
      <View style={{ paddingTop: 12 }}>
        <CardButton title={commercial ? "Request Commercial Estimate" : "Select Package"} onPress={() => openPackage(pkg.id)} />
      </View>
    </View>
  );
}

const Feature = ({ text, color }) => (
  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
    <CircleCheck size={14} color={color} style={{ marginTop: 2 }} />
    <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 15.8, fontWeight: "500", color: S[700] }}>{text}</Text>
  </View>
);

function PackagesEmpty({ loading, label, searching }) {
  return (
    <View style={styles.dashed}>
      <Building2 size={40} color={S[300]} style={{ marginBottom: 8 }} />
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: S[800], textAlign: "center" }}>
        {loading ? "Loading packages…" : searching ? `No ${label} packages match your search` : `No ${label} packages are available right now`}
      </Text>
      {loading ? null : (
        <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: S[500], textAlign: "center" }}>
          {searching ? "Try a different word, or clear the search." : "Please check back soon, or send us an enquiry and we will help you directly."}
        </Text>
      )}
    </View>
  );
}

function LiveProject({ project }) {
  const agreed = Number(project.agreedValue) || 0;
  const pct = agreed > 0 ? Math.round(((Number(project.releasedAmount) || 0) / agreed) * 100) : 0;
  return (
    <Pressable onPress={() => router.push(`/construction/projects/${project._id}`)} style={[styles.card, { width: 288, padding: 16 }]}>
      <View style={styles.between}>
        <View style={styles.number}><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: "#7b3306" }}>{project.projectNumber || "Project"}</Text></View>
        <Text style={{ fontSize: 12, fontWeight: "700", color: "#009966" }}>{pct}% Paid</Text>
      </View>
      <Text heading numberOfLines={1} style={{ marginTop: 8, fontSize: 14, lineHeight: 20, fontWeight: "800", color: S[900] }}>{project.title || project.projectNumber}</Text>
      <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, lineHeight: 16, color: S[500] }}>{project.contractorId?.businessName || "Verified Contractor"}</Text>
      <View style={{ height: 6, marginTop: 12, borderRadius: 3, backgroundColor: S[100], overflow: "hidden" }}>
        <LinearGradient colors={["#fe9a00", "#00bc7d"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.min(pct, 100)}%`, height: 6, borderRadius: 3 }} />
      </View>
    </Pressable>
  );
}

function EndToEnd({ query }) {
  const [tab, setTab] = useState("residential");
  const { data: packages, loading } = useLoad(loadPackages, []);
  const { data: projects } = useLoad(loadProjects, [], { silent: true });
  const shown = (packages || []).filter((p) => matches(query, [p.name, p.tagline, p.description, ...p.features]));
  const bySegment = (s) => shown.filter((p) => p.segment === s);
  const residential = tab === "residential";
  const list = bySegment(tab);

  return (
    <>
      {projects?.length ? (
        <View style={{ gap: 12 }}>
          <View style={styles.between}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#00bc7d" }} />
              <Text heading style={{ fontSize: 12, lineHeight: 16, fontWeight: "900", letterSpacing: 0.6, color: S[700] }}>{`ACTIVE LIVE PROJECTS (${projects.length})`}</Text>
            </View>
            <Pressable hitSlop={8} onPress={() => router.push("/construction/projects")} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: "#e17100" }}>See All</Text>
              <ChevronRight size={14} color="#e17100" />
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ gap: 12, paddingHorizontal: PAD, paddingBottom: 4 }}>
            {projects.map((p) => <LiveProject key={p._id} project={p} />)}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.protect}>
        <ShieldCheck size={16} color="#009966" />
        <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 15.8, fontWeight: "500", color: S[600] }}>
          <Text style={{ fontSize: 11.5, fontWeight: "700", color: S[900] }}>100% Price & Escrow Protection</Text> · Staged milestone payouts
        </Text>
      </View>

      <View style={styles.tabs}>
        {[
          ["residential", "Residential", House, "#e17100"],
          ["commercial", "Commercial", Building2, "#155dfc"],
        ].map(([id, label, Icon, tint]) => {
          const on = tab === id;
          return (
            <Pressable key={`${id}-${on}`} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(id)} style={[styles.tab, on && { backgroundColor: "#fff", ...SHADOW.xs }]}>
              <Icon size={14} color={on ? tint : S[500]} />
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "800", color: on ? S[900] : S[600] }}>{label}</Text>
              <View style={{ borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: on ? S[100] : "rgba(202,213,226,0.6)" }}>
                <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: on ? S[700] : S[600] }}>{bySegment(id).length}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ gap: 12 }}>
        <View style={[styles.between, { alignItems: "flex-start", gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {residential ? <House size={16} color="#e17100" /> : <Building2 size={16} color="#155dfc" />}
              <Text heading style={{ fontSize: 16, lineHeight: 22, fontWeight: "900", color: S[900] }}>{residential ? "Residential Packages" : "Commercial & Industrial"}</Text>
            </View>
            <Text style={styles.muted115}>{residential ? "Houses, villas & turnkey builds" : "Offices, showrooms, warehouses & turnkey fitouts"}</Text>
          </View>
          {residential && (packages || []).some((p) => p.segment === "residential") ? (
            <Pressable onPress={() => openPackage()} style={styles.custom}>
              <SlidersHorizontal size={14} color={S[600]} />
              <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: S[800] }}>Custom Build</Text>
            </Pressable>
          ) : null}
        </View>
        {list.length ? list.map((p) => <PackageCard key={p.id} pkg={p} />) : <PackagesEmpty loading={loading} label={tab} searching={Boolean(query)} />}
      </View>
    </>
  );
}

export const EndToEndScreen = withScreenRefresh(function EndToEndScreen() {
  return <SectionPage section="end-to-end">{(query) => <EndToEnd query={query} />}</SectionPage>;
});

function BudgetCard({ service }) {
  const features = (service.features || []).slice(0, 4);
  return (
    <View style={[styles.card, SHADOW.xs, { overflow: "hidden" }]}>
      {service.image ? <AppImage src={service.image} width={400} placeholderType="none" style={{ width: "100%", height: 112 }} /> : null}
      <View style={{ padding: 14, gap: 8 }}>
        <View style={[styles.between, { alignItems: "flex-start", gap: 10 }]}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            {service.image ? null : <IconBox Icon={Receipt} bg="#ecfdf5" color="#009966" border="#d0fae5" />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text heading style={{ fontSize: 15, lineHeight: 18.75, fontWeight: "900", color: S[900] }}>{service.name}</Text>
              {service.tagline ? <Text style={[styles.muted12, { marginTop: 2, lineHeight: 16.5 }]}>{service.tagline}</Text> : null}
            </View>
          </View>
          {service.badge ? (
            <View style={[styles.badge, { backgroundColor: "#ecfdf5", borderColor: "#a4f4cf" }]}>
              <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 0.5, color: "#006045" }}>{service.badge.toUpperCase()}</Text>
            </View>
          ) : null}
        </View>
        {service.description ? <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 16.5, fontWeight: "500", color: S[600] }}>{service.description}</Text> : null}
        {features.length ? <View style={{ gap: 4 }}>{features.map((f) => <Feature key={f} text={f} color="#00bc7d" />)}</View> : null}
        <View style={[styles.cardFoot, { paddingTop: 10, gap: 8 }]}>
          <View style={[styles.between, { alignItems: "baseline" }]}>
            {service.price != null ? (
              <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: S[500] }}>{"From "}</Text>
                <Text style={{ fontSize: 18, lineHeight: 28, fontWeight: "900", color: S[900] }}>{fullMoney(service.price)}</Text>
                {service.unit ? <Text style={{ marginLeft: 4, fontSize: 11, fontWeight: "700", color: S[500] }}>{service.unit}</Text> : null}
              </View>
            ) : (
              <Text style={{ fontSize: 12, fontWeight: "800", color: S[900] }}>Quoted after a site visit</Text>
            )}
            {service.typicalDurationText ? <Text style={{ fontSize: 11, fontWeight: "600", color: S[500] }}>{service.typicalDurationText}</Text> : null}
          </View>
          <CardButton title="Book a site visit" color="#009966" onPress={() => router.push(`/construction/budget-friendly/book/${service._id}`)} />
        </View>
      </View>
    </View>
  );
}

function BudgetFriendly({ query }) {
  const { data, loading } = useLoad(() => constructionApi.getBudgetServices(), []);
  if (loading) return <Bones height={176} radius={24} />;
  const services = (data || []).filter((s) => matches(query, [s.name, s.tagline, s.description]));
  if (!services.length) {
    return (
      <View style={[styles.dashed, { borderRadius: 24, padding: 24 }]}>
        <Receipt size={36} color={S[300]} />
        <Text heading style={{ marginTop: 10, fontSize: 16, lineHeight: 24, fontWeight: "900", color: S[900], textAlign: "center" }}>{query ? "No budget friendly services match your search" : "No budget friendly services yet"}</Text>
        <Text style={{ marginTop: 4, fontSize: 12, lineHeight: 19.5, color: S[500], textAlign: "center" }}>{query ? "Try a different word, or clear the search." : "We are adding these soon. Please check back shortly."}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Receipt size={18} color="#009966" />
          <Text heading style={{ fontSize: 16, lineHeight: 24, fontWeight: "900", color: S[900] }}>Budget Friendly Services</Text>
        </View>
        <Text style={styles.muted12}>Practical construction solutions designed to keep your project within budget</Text>
      </View>
      {services.map((s) => <BudgetCard key={s._id} service={s} />)}
    </View>
  );
}

export const BudgetFriendlyScreen = withScreenRefresh(function BudgetFriendlyScreen() {
  return <SectionPage section="budget-friendly">{(query) => <BudgetFriendly query={query} />}</SectionPage>;
});

const styles = StyleSheet.create({
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  card: { borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", ...SHADOW["2xs"] },
  cardFoot: { borderTopWidth: 1, borderTopColor: S[100] },
  iconBox: { borderRadius: 14, alignItems: "center", justifyContent: "center" },
  muted11: { fontSize: 11, lineHeight: 16.5, fontWeight: "500", color: S[500] },
  muted115: { fontSize: 11.5, lineHeight: 17.25, fontWeight: "500", color: S[500] },
  muted12: { fontSize: 12, lineHeight: 16, fontWeight: "500", color: S[500] },
  active: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, borderColor: "#a4f4cf", backgroundColor: "#ecfdf5", paddingHorizontal: 10, paddingVertical: 4 },
  strip: { justifyContent: "center", backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "rgba(226,232,240,0.8)", paddingHorizontal: PAD, paddingVertical: 10, ...SHADOW["2xs"], zIndex: 4 },
  search: { height: 38, borderRadius: 24, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingLeft: 40, paddingRight: 36, paddingVertical: 0, fontSize: 12, color: S[900] },
  clear: { position: "absolute", right: PAD + 12, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: S[100] },
  allServices: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 6, ...SHADOW.xs },
  cardButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14, paddingVertical: 8 },
  badge: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  dashed: { alignItems: "center", borderRadius: 32, borderWidth: 1, borderStyle: "dashed", borderColor: S[300], backgroundColor: "#fff", padding: 32 },
  number: { borderRadius: 8, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fef3c6", paddingHorizontal: 8, paddingVertical: 2 },
  protect: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: "rgba(226,232,240,0.9)", backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 8 },
  tabs: { flexDirection: "row", gap: 4, borderRadius: 24, backgroundColor: "rgba(226,232,240,0.7)", padding: 4 },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 14, paddingVertical: 6 },
  custom: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, borderWidth: 1, borderColor: S[300], backgroundColor: "#fff", paddingHorizontal: 12, paddingVertical: 6 },
});
