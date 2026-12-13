// Web construction/user/pages/Home.jsx: the chooser (/construction) with banners, the three
// services and popular packages; and each section page — End-to-End (/construction/end-to-end),
// Budget Friendly (/construction/budget-friendly) and Material Services (/construction/materials).
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Building2, ClipboardList, FolderKanban, HardHat, Layers, Minus, Package, Plus, Receipt, Search, X } from "lucide-react-native";
import { Text, toast } from "../../components/ui";
import AppImage from "../../components/ui/AppImage";
import {
  Card,
  EmptyState,
  ListRow,
  Loader,
  Page,
  Pill,
  PrimaryButton,
  Section,
  SLATE,
  Tabs,
  rupees,
  useLoad,
  useModuleTheme,
} from "../../components/kit";
import constructionApi from "../../api/construction";
import { setMaterialCart } from "./materialCart";

const toPackage = (pkg) => ({
  id: pkg._id,
  segment: pkg.segment,
  name: pkg.name,
  tagline: pkg.tagline || "",
  price: Number(pkg.price) || 0,
  unit: pkg.unit || "per sq.ft",
  visitingFee: Number(pkg.visitingFee) || 0,
  badge: pkg.badge || "",
  popular: Boolean(pkg.isPopular),
  features: pkg.features || [],
  description: pkg.description || "",
});

function SearchBar({ value, onChange, placeholder }) {
  return (
    <View style={styles.search}>
      <Search size={16} color={SLATE[400]} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={SLATE[400]}
        style={{ flex: 1, fontSize: 13.5, color: SLATE[900], fontFamily: "Inter_400Regular" }}
      />
      {value ? (
        <Pressable hitSlop={8} onPress={() => onChange("")}>
          <X size={14} color={SLATE[500]} />
        </Pressable>
      ) : null}
    </View>
  );
}

function PackageCard({ pkg }) {
  const theme = useModuleTheme();
  return (
    <Card onPress={() => router.push(`/construction/end-to-end/select-package/${pkg.id}`)} style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{pkg.name}</Text>
          {pkg.tagline ? <Text style={styles.small}>{pkg.tagline}</Text> : null}
        </View>
        {pkg.badge || pkg.popular ? <Pill tone="amber">{pkg.badge || "Popular"}</Pill> : null}
      </View>
      <Text style={{ marginTop: 8, fontSize: 18, fontWeight: "800", color: SLATE[900] }}>
        {rupees(pkg.price)} <Text style={{ fontSize: 11, color: SLATE[500], fontWeight: "600" }}>{pkg.unit}</Text>
      </Text>
      {pkg.features.slice(0, 4).map((f) => (
        <Text key={String(f)} style={[styles.small, { marginTop: 3 }]}>• {String(f)}</Text>
      ))}
      <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: theme.accent }}>
        {pkg.visitingFee > 0 ? `Site visit ${rupees(pkg.visitingFee)} · Book now →` : "Free site visit · Book now →"}
      </Text>
    </Card>
  );
}

function BannerStrip({ banners }) {
  if (!banners?.length) return null;
  return (
    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
      {banners.map((b, i) => (
        <Pressable
          key={b._id || i}
          onPress={() => {
            const link = String(b.link || b.ctaLink || "");
            if (link.startsWith("/")) router.push(link);
          }}
        >
          <AppImage src={b.image || b.imageUrl} style={styles.banner} placeholderType="none" />
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function ConstructionHomeScreen() {
  const theme = useModuleTheme();
  const { data, loading, refreshing, refresh } = useLoad(async () => {
    const [packages, projects, banners] = await Promise.all([
      constructionApi.getPackages().catch(() => []),
      constructionApi.listProjects({ limit: 3 }).catch(() => ({ rows: [] })),
      constructionApi.getBanners().catch(() => []),
    ]);
    return { packages: packages.map(toPackage), projects: projects.rows || [], banners };
  }, []);
  const residential = (data?.packages || []).filter((p) => p.segment === "residential");

  return (
    <Page
      title="Construction"
      subtitle="Turnkey builds, site services & bulk materials"
      backTo="/"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        data?.projects?.length ? (
          <Pressable onPress={() => router.push("/construction/projects")} style={styles.liveBtn}>
            <View style={styles.dot} />
            <Text style={{ fontSize: 11, fontWeight: "700", color: "#047857" }}>{data.projects.length} Active</Text>
          </Pressable>
        ) : null
      }
    >
      <BannerStrip banners={data?.banners} />

      <Card onPress={() => router.push("/construction/end-to-end")} style={{ marginTop: 14 }}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={[styles.icon, { backgroundColor: "#FEF3C7" }]}>
            <HardHat size={22} color="#B45309" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "800", color: SLATE[900] }}>End-to-End Service</Text>
            <Text style={styles.small}>Residential and Commercial</Text>
          </View>
        </View>
        <Text style={[styles.small, { marginTop: 8, color: SLATE[600] }]}>
          Complete construction management, from planning and design to handover.
        </Text>
      </Card>

      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
        {[
          { id: "budget-friendly", title: "Budget Friendly", subtitle: "Plaster, repairs & targeted jobs", Icon: Receipt, bg: "#D1FAE5", fg: "#047857" },
          { id: "materials", title: "Material Services", subtitle: "Cement, steel, tiles & sand", Icon: Layers, bg: "#DBEAFE", fg: "#1D4ED8" },
        ].map(({ id, title, subtitle, Icon, bg, fg }) => (
          <Card key={id} onPress={() => router.push(`/construction/${id}`)} style={{ flex: 1 }}>
            <View style={[styles.icon, { backgroundColor: bg, width: 38, height: 38 }]}>
              <Icon size={18} color={fg} />
            </View>
            <Text style={{ marginTop: 10, fontSize: 14, fontWeight: "800", color: SLATE[900] }}>{title}</Text>
            <Text style={styles.small}>{subtitle}</Text>
          </Card>
        ))}
      </View>

      {loading ? (
        <Loader />
      ) : residential.length ? (
        <Section
          title="Popular packages"
          action={
            <Pressable onPress={() => router.push("/construction/end-to-end")}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: theme.accent }}>View all</Text>
            </Pressable>
          }
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {residential.slice(0, 4).map((pkg) => (
              <Card key={pkg.id} onPress={() => router.push(`/construction/end-to-end/select-package/${pkg.id}`)} style={{ width: 170 }}>
                <Building2 size={18} color={theme.primary} />
                <Text style={[styles.title, { marginTop: 8 }]} numberOfLines={1}>{pkg.name}</Text>
                {pkg.tagline ? <Text style={styles.small} numberOfLines={1}>{pkg.tagline}</Text> : null}
                <Text style={{ marginTop: 8, fontSize: 13, fontWeight: "800", color: SLATE[900] }}>
                  {rupees(pkg.price)} <Text style={{ fontSize: 10.5, color: SLATE[500] }}>{pkg.unit}</Text>
                </Text>
              </Card>
            ))}
          </ScrollView>
        </Section>
      ) : null}

      <Section title="Your activity">
        <ListRow icon={ClipboardList} title="My site visits" subtitle="Track bookings and visit OTPs" onPress={() => router.push("/construction/site-visits")} />
        <ListRow icon={Receipt} title="My quotations" subtitle="Review and accept quotes" onPress={() => router.push("/construction/quotations")} />
        <ListRow icon={FolderKanban} title="My projects" subtitle="Payments, stages, documents and messages" onPress={() => router.push("/construction/projects")} />
        <ListRow icon={Package} title="My material requests" subtitle="Track material quotes & deliveries" onPress={() => router.push("/construction/material-requests")} />
      </Section>
    </Page>
  );
}

export function EndToEndScreen() {
  const [segment, setSegment] = useState("residential");
  const [query, setQuery] = useState("");
  const { data, loading, refreshing, refresh } = useLoad(async () => (await constructionApi.getPackages()).map(toPackage), []);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data || [])
      .filter((p) => p.segment === segment)
      .filter(
        (p) =>
          !q ||
          [p.name, p.tagline, p.description, ...(p.features || [])].some((v) => String(v || "").toLowerCase().includes(q)),
      );
  }, [data, segment, query]);
  return (
    <Page title="End-to-End Service" subtitle="Residential and Commercial" backTo="/construction" refreshing={refreshing} onRefresh={refresh}>
      <SearchBar value={query} onChange={setQuery} placeholder="Search packages, villas, steel..." />
      <View style={{ marginTop: 12 }}>
        <Tabs
          value={segment}
          onChange={setSegment}
          tabs={[
            { value: "residential", label: "Residential" },
            { value: "commercial", label: "Commercial" },
          ]}
        />
      </View>
      <View style={{ marginTop: 14 }}>
        {loading ? (
          <Loader />
        ) : list.length ? (
          list.map((p) => <PackageCard key={p.id} pkg={p} />)
        ) : (
          <EmptyState
            icon={Building2}
            title={query ? "No packages match your search" : "No packages yet"}
            detail={query ? "Try another word." : "Packages will appear here once they are published."}
          />
        )}
      </View>
    </Page>
  );
}

export function BudgetFriendlyScreen() {
  const [query, setQuery] = useState("");
  const { data, loading, refreshing, refresh } = useLoad(() => constructionApi.getBudgetServices(), []);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data || []).filter((s) => !q || [s.name, s.tagline, s.description].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [data, query]);
  return (
    <Page title="Budget Friendly Service" subtitle="Value-first planning and execution" backTo="/construction" refreshing={refreshing} onRefresh={refresh}>
      <SearchBar value={query} onChange={setQuery} placeholder="Search services..." />
      <View style={{ marginTop: 14 }}>
        {loading ? (
          <Loader />
        ) : list.length ? (
          list.map((s) => (
            <Card key={s._id} padded={false} style={{ marginBottom: 12, overflow: "hidden" }}>
              {s.image ? <AppImage src={s.image} style={{ width: "100%", height: 112 }} placeholderType="none" /> : null}
              <View style={{ padding: 14 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{s.name}</Text>
                    {s.tagline ? <Text style={styles.small}>{s.tagline}</Text> : null}
                  </View>
                  {s.badge ? <Pill tone="green">{s.badge}</Pill> : null}
                </View>
                {s.description ? <Text style={[styles.small, { marginTop: 6, color: SLATE[600] }]} numberOfLines={3}>{s.description}</Text> : null}
                {(s.features || []).slice(0, 4).map((f) => (
                  <Text key={String(f)} style={[styles.small, { marginTop: 3 }]}>• {String(f)}</Text>
                ))}
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 10 }}>
                  <View>
                    {s.price != null ? (
                      <Text style={{ fontSize: 18, fontWeight: "800", color: SLATE[900] }}>
                        {rupees(s.price)} <Text style={{ fontSize: 11, color: SLATE[500] }}>{s.unit || ""}</Text>
                      </Text>
                    ) : (
                      <Text style={styles.small}>Quoted after site visit</Text>
                    )}
                    {s.typicalDurationText ? <Text style={styles.small}>{s.typicalDurationText}</Text> : null}
                  </View>
                  <PrimaryButton style={{ height: 40 }} title="Book" onPress={() => router.push(`/construction/budget-friendly/book/${s._id}`)} />
                </View>
              </View>
            </Card>
          ))
        ) : (
          <EmptyState icon={Receipt} title={query ? "No services match your search" : "No services yet"} />
        )}
      </View>
    </Page>
  );
}

export function MaterialsScreen() {
  const theme = useModuleTheme();
  const [query, setQuery] = useState("");
  const [basket, setBasket] = useState({});
  const { data, loading, refreshing, refresh } = useLoad(() => constructionApi.getMaterials(), []);
  const materials = data || [];
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials.filter((m) => !q || [m.name, m.category, m.description].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [materials, query]);
  const lines = Object.entries(basket).filter(([, q]) => Number(q) > 0);
  const estimate = lines.reduce((sum, [id, q]) => sum + (Number(materials.find((m) => m._id === id)?.price) || 0) * Number(q), 0);

  const step = (m, dir) =>
    setBasket((b) => {
      const min = Number(m.minOrderQty) || 1;
      const current = Number(b[m._id]) || 0;
      let next = dir > 0 ? (current ? current + 1 : min) : current - 1;
      if (next < min) next = 0;
      const copy = { ...b };
      if (next <= 0) delete copy[m._id];
      else copy[m._id] = next;
      return copy;
    });

  const checkout = () => {
    if (!lines.length) {
      toast.error("Your request is empty. Add materials first.");
      return;
    }
    setMaterialCart(lines.map(([materialId, quantity]) => ({ materialId, quantity: Number(quantity) })));
    router.push("/construction/materials/checkout");
  };

  return (
    <Page
      title="Material Services"
      subtitle="Cement, steel, tiles and more"
      backTo="/construction"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <Pressable onPress={() => router.push("/construction/material-requests")} style={styles.liveBtn}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: SLATE[700] }}>My requests</Text>
        </Pressable>
      }
      footer={
        lines.length ? (
          <PrimaryButton title={`Request quote · ${lines.length} item${lines.length === 1 ? "" : "s"} · ≈${rupees(estimate)}`} onPress={checkout} />
        ) : null
      }
    >
      <SearchBar value={query} onChange={setQuery} placeholder="Search cement, steel, tiles..." />
      <View style={{ marginTop: 14 }}>
        {loading ? (
          <Loader />
        ) : list.length ? (
          list.map((m) => {
            const qty = Number(basket[m._id]) || 0;
            return (
              <Card key={m._id} style={[styles.row, { marginBottom: 10 }]}>
                <AppImage src={m.image} style={styles.thumb} placeholderType="none" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={2}>{m.name}</Text>
                  <Text style={styles.small}>{[m.category, m.specifications].filter(Boolean).join(" · ")}</Text>
                  <Text style={{ marginTop: 4, fontSize: 14, fontWeight: "800", color: SLATE[900] }}>
                    {rupees(m.price)} <Text style={{ fontSize: 11, color: SLATE[500] }}>/ {m.unit}</Text>
                  </Text>
                  {Number(m.minOrderQty) > 1 ? <Text style={styles.small}>Min order {m.minOrderQty} {m.unit}</Text> : null}
                </View>
                {m.inStock === false ? (
                  <Pill tone="red">Out of stock</Pill>
                ) : qty ? (
                  <View style={[styles.stepper, { borderColor: theme.primary }]}>
                    <Pressable hitSlop={6} onPress={() => step(m, -1)}><Minus size={15} color={theme.primary} /></Pressable>
                    <Text style={{ minWidth: 22, textAlign: "center", fontWeight: "800", color: SLATE[900] }}>{qty}</Text>
                    <Pressable hitSlop={6} onPress={() => step(m, 1)}><Plus size={15} color={theme.primary} /></Pressable>
                  </View>
                ) : (
                  <PrimaryButton variant="outline" style={{ height: 36, paddingHorizontal: 14 }} title="Add" onPress={() => step(m, 1)} />
                )}
              </Card>
            );
          })
        ) : (
          <EmptyState icon={Layers} title={query ? "No materials match your search" : "No materials yet"} />
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: "800", color: SLATE[900] },
  small: { fontSize: 12, color: SLATE[500], marginTop: 2 },
  icon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  liveBtn: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "#A7F3D0", backgroundColor: "#ECFDF5", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#10B981" },
  banner: { width: 330, aspectRatio: 16 / 7, borderRadius: 16, backgroundColor: SLATE[100] },
  search: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: SLATE[200], borderRadius: 16, paddingHorizontal: 12, height: 46 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 60, height: 60, borderRadius: 12, backgroundColor: SLATE[100] },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
});
