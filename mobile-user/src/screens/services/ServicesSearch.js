// Full-screen search over categories, services and the options inside them (web SearchOverlay).
import { ArrowLeft, ChevronRight, Clock, Layers, Search, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import hs from "../../api/homeservice";
import { H, idOf, Media } from "../../components/services/ui";
import { Text, useScopedFont } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { store } from "../../storage";
import { openCategory, openService } from "./nav";

const RECENT_KEY = "hs_recent_searches";
const TONES = {
  Category: ["#ecfdf5", "#009966"],
  Service: ["#fff7ed", "#f54900"],
  Package: ["#faf5ff", "#9810fa"],
  Option: ["#fffbeb", "#e17100"],
};

// Exact match, then starts with, then a word that starts with, then contains.
const rank = (title, q) => {
  const t = (title || "").toLowerCase().trim();
  if (t === q) return 0;
  if (t.startsWith(q)) return 1;
  if (t.split(/[\s\-&/,]+/).some((w) => w.startsWith(q))) return 2;
  return t.includes(q) ? 3 : 4;
};

function buildResults(q, categories, services) {
  const has = (text) => Boolean(text?.toLowerCase().includes(q));
  const rows = categories.filter((c) => has(c.title)).map((c) => ({ kind: "Category", title: c.title, image: c.icon, note: "Browse category", category: c }));
  services.forEach((s) => {
    const base = { serviceId: idOf(s), image: s.icon || s.imageUrl || s.image };
    rows.push({ ...base, kind: "Service", title: s.title || "", note: s.category || s.subCategoryTitle || "Service", price: s.price });
    (s.packages || [])
      .filter((p) => has(p.title) || has(p.description) || p.includedItems?.some((i) => has(i.selectedItemTitle)))
      .forEach((p) => rows.push({ ...base, kind: "Package", title: p.title, image: p.imageUrl || base.image, note: `Package in ${s.title}`, price: p.price || s.price }));
    (s.variants || [])
      .filter((v) => has(v.title) || has(v.category))
      .forEach((v) => rows.push({ ...base, kind: "Option", title: v.title, image: v.iconUrl || base.image, note: `Option in ${s.title}`, price: s.price }));
    (s.serviceGroups || []).forEach((g) =>
      (g.items || []).filter((i) => has(i.title)).forEach((i) => rows.push({ ...base, kind: "Option", title: i.title, image: i.imageUrl || base.image, note: `${g.title || "Option"} in ${s.title}`, price: s.price })),
    );
  });
  const seen = new Set();
  return rows
    .filter((r) => {
      const key = `${(r.title || "").toLowerCase()}_${r.kind}`;
      return r.title && !seen.has(key) && seen.add(key);
    })
    .sort((a, b) => rank(a.title, q) - rank(b.title, q) || a.title.length - b.title.length);
}

function Result({ item, onPress }) {
  const [bg, color] = TONES[item.kind];
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.result, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={styles.thumb}>
        {item.image ? <Media src={item.image} width={56} style={StyleSheet.absoluteFill} /> : <Layers size={28} color={H.muted} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text heading numberOfLines={1} style={{ fontSize: 15, lineHeight: 22.5, fontWeight: "600", color: H.text }}>{item.title}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
          <Text style={[styles.kind, { backgroundColor: bg, color }]}>{item.kind}</Text>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 11, fontWeight: "500", color: H.muted }}>{item.note}</Text>
        </View>
      </View>
      {item.price > 0 ? <Text style={{ fontSize: 12, fontWeight: "700", color: "#101828" }}>₹{item.price}</Text> : null}
      <ChevronRight size={20} color={H.text} opacity={0.4} />
    </Pressable>
  );
}

function SearchPage({ onClose, categories, onCategory }) {
  const insets = useSafeAreaInsets();
  const font = useScopedFont("500");
  const { location } = useAppLocation();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null); // { q, rows }
  const [recent, setRecent] = useState([]);
  const q = query.trim().toLowerCase();

  useEffect(() => {
    store.get(RECENT_KEY).then((list) => Array.isArray(list) && setRecent(list.slice(0, 5)));
  }, []);

  useEffect(() => {
    if (!q) return undefined;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await hs.getServices({ search: q }, location).catch(() => null);
      if (live) setFound({ q, rows: buildResults(q, categories, res?.services || []) });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, categories, location]);

  const open = (item) => {
    store.set(RECENT_KEY, [item.title, ...recent.filter((s) => s !== item.title)].slice(0, 5));
    onClose();
    if (item.category) (onCategory || openCategory)(item.category);
    else openService(item.serviceId);
  };
  const clearRecent = () => {
    setRecent([]);
    store.remove(RECENT_KEY);
  };

  const searching = q && found?.q !== q;
  return (
    <View style={{ flex: 1, backgroundColor: "#fff", paddingTop: insets.top }}>
      <View style={styles.head}>
        <Pressable accessibilityLabel="Close search" onPress={onClose} style={styles.back}><ArrowLeft size={20} color={H.text} /></Pressable>
        <View style={styles.box}>
          <Search size={20} color={H.muted} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={(v) => !v.startsWith(" ") && !v.includes("  ") && setQuery(v)}
            placeholder="Search for services, packages, repairs..."
            placeholderTextColor={H.muted}
            returnKeyType="search"
            style={[styles.input, font]}
          />
          {query ? (
            <Pressable accessibilityLabel="Clear" hitSlop={10} onPress={() => setQuery("")} style={styles.clear}><X size={12} color={H.sub} /></Pressable>
          ) : null}
        </View>
      </View>
      {!q ? (
        recent.length ? (
          <View style={{ padding: 16 }}>
            <View style={styles.between}>
              <Text heading style={[styles.caps, { fontWeight: "900" }]}>Recent Searches</Text>
              <Pressable hitSlop={10} onPress={clearRecent}><Text style={{ fontSize: 12, fontWeight: "700", color: H.brand }}>Clear</Text></Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              {recent.map((term) => (
                <Pressable key={term} onPress={() => setQuery(term)} style={styles.term}>
                  <Clock size={12} color={H.sub} opacity={0.6} />
                  <Text style={{ fontSize: 12, color: H.sub }}>{term}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null
      ) : searching ? (
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 40, opacity: 0.6 }}>
          <ActivityIndicator color={H.brand} />
          <Text style={{ color: H.muted }}>Searching...</Text>
        </View>
      ) : (
        <FlatList
          data={found.rows}
          keyExtractor={(r, i) => `${r.kind}-${r.title}-${i}`}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={found.rows.length ? (
            <View style={[styles.between, { marginVertical: 4 }]}>
              <Text style={[styles.caps, { fontWeight: "700" }]}>Search Results</Text>
              <Text style={styles.count}>{found.rows.length} found</Text>
            </View>
          ) : null}
          ListEmptyComponent={
            <View style={{ alignItems: "center", paddingVertical: 64, opacity: 0.6 }}>
              <Text style={{ fontSize: 30, marginBottom: 8 }}>🔍</Text>
              <Text heading style={{ fontWeight: "700", color: "#1e2939" }}>No results found</Text>
              <Text style={{ fontSize: 12, marginTop: 4, color: H.muted }}>{`We couldn't find anything matching "${query}"`}</Text>
            </View>
          }
          renderItem={({ item }) => <Result item={item} onPress={() => open(item)} />}
        />
      )}
    </View>
  );
}

export default function ServicesSearch({ visible, onClose, ...props }) {
  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <SearchPage onClose={onClose} {...props} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: H.border },
  back: { width: 40, height: 40, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: H.card, alignItems: "center", justifyContent: "center" },
  box: { flex: 1, height: 50, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  input: { flex: 1, height: 48, paddingVertical: 0, fontSize: 16, color: H.text },
  clear: { width: 20, height: 20, borderRadius: 10, backgroundColor: H.border, alignItems: "center", justifyContent: "center" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  caps: { fontSize: 12, letterSpacing: 1.2, textTransform: "uppercase", color: H.muted },
  count: { fontSize: 10, fontWeight: "500", color: H.muted, backgroundColor: H.divider, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  term: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: H.border },
  result: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: H.border, backgroundColor: "#fff" },
  thumb: { width: 56, height: 56, borderRadius: 14, borderWidth: 1, borderColor: H.border, backgroundColor: H.divider, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  kind: { fontSize: 10, lineHeight: 15, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: "hidden" },
});
