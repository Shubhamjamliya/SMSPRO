// Grocery search (web quickCommerce/user/pages/SearchPage.jsx).
import { useLocalSearchParams } from "expo-router";
import { ArrowLeft, ChevronRight, History, Mic, Search, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import quick from "../../api/quick";
import { useLoad } from "../../components/kit";
import ProductCard from "../../components/quick/ProductCard";
import { MiniCart } from "../../components/quick/QuickParts";
import useVoiceSearch from "../../components/shell/useVoiceSearch";
import { inputFont, Screen, Skeleton, Text } from "../../components/ui";
import { useAppLocation } from "../../context/LocationContext";
import { KEYS, store } from "../../storage";
import { shadow, tw } from "../../theme/tokens";
import { BRAND, goBack, productsOf, withoutMrp } from "./lib";

const DEBOUNCE_MS = 250;
const MAX_HISTORY = 10;

export default function QuickSearchScreen() {
  const { q } = useLocalSearchParams();
  const { width } = useWindowDimensions();
  const accent = BRAND;
  const { location } = useAppLocation();
  const [query, setQuery] = useState(String(q || ""));
  const [term, setTerm] = useState(query.trim());
  const [history, setHistory] = useState([]);

  useEffect(() => {
    store.get(KEYS.quickSearches, []).then(setHistory);
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const keep = (list) => {
    setHistory(list);
    store.set(KEYS.quickSearches, list);
  };
  const save = (text) => {
    const value = String(text).trim();
    if (value) keep([value, ...history.filter((h) => h !== value)].slice(0, MAX_HISTORY));
  };
  const { isListening, startListening } = useVoiceSearch((text) => {
    setQuery(text);
    save(text);
  });

  const hasPoint = Boolean(Number(location?.latitude) && Number(location?.longitude));
  const { data, loading } = useLoad(
    async () => ({ term, list: hasPoint ? productsOf(await quick.getProducts({ limit: 100, ...(term ? { search: term } : {}) }, location)).map(withoutMrp) : [] }),
    [term, hasPoint, location?.latitude, location?.longitude],
    { silent: true },
  );
  const results = useMemo(() => {
    if (!term) return [];
    const needle = term.toLowerCase();
    return (data?.list || []).filter((p) => p.name?.toLowerCase().includes(needle) || p.categoryId?.name?.toLowerCase().includes(needle));
  }, [data, term]);
  const cheapest = useMemo(() => [...(data?.list || [])].sort((a, b) => a.price - b.price).slice(0, 10), [data]);
  const waiting = loading || data?.term !== term;

  return (
    <Screen background="#F5F7F8">
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={6} onPress={goBack} style={{ padding: 8, marginLeft: -8 }}>
          <ArrowLeft size={24} color={tw.slate800} />
        </Pressable>
        <View style={styles.field}>
          <Search size={20} color={tw.slate400} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => save(query)}
            returnKeyType="search"
            placeholder={'Search quick products like "eggs"'}
            placeholderTextColor={tw.slate400}
            style={[inputFont, styles.input, query ? { fontWeight: "700" } : null]}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQuery("")} style={styles.clear}>
              <X size={14} color={tw.slate600} />
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Search by voice" hitSlop={4} onPress={startListening} style={[styles.mic, isListening && { backgroundColor: accent }]}>
            <Mic size={20} color={isListening ? "#ffffff" : tw.slate400} />
          </Pressable>
        </View>
      </View>

      {term ? (
        <FlatList
          data={waiting && !results.length ? [] : results}
          numColumns={2}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          onTouchStart={() => results.length && !history.includes(term) && save(term)}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 112 }}
          renderItem={({ item }) => <ProductCard product={item} width={(width - 44) / 2} />}
          ListHeaderComponent={
            <View style={[styles.between, { marginBottom: 4 }]}>
              <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "800", letterSpacing: -0.45, color: tw.slate800 }}>Search Results</Text>
              <Text style={{ fontSize: 12, fontWeight: "700", letterSpacing: 1.2, color: tw.slate400 }}>{results.length} FOUND</Text>
            </View>
          }
          ListEmptyComponent={
            waiting ? null : (
              <View style={{ alignItems: "center", paddingVertical: 64 }}>
                <View style={styles.noneIcon}><Search size={32} color={tw.slate300} /></View>
                <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", color: tw.slate800, marginBottom: 4 }}>No products found</Text>
                <Text style={{ fontSize: 14, color: tw.slate400 }}>Try different keywords or check spelling.</Text>
              </View>
            )
          }
        />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 16, gap: 24, paddingBottom: 112 }}>
          {history.length ? (
            <View>
              <Text heading style={styles.recent}>RECENTLY SEARCHED</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
                {history.map((text) => (
                  <Pressable key={text} accessibilityRole="button" onPress={() => setQuery(text)} style={styles.chip}>
                    <View style={[styles.chipIcon, { backgroundColor: `${accent}20` }]}><History size={12} color={accent} /></View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tw.slate900 }}>{text}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${text}`} hitSlop={8} onPress={() => keep(history.filter((h) => h !== text))} style={{ marginLeft: 4, padding: 2 }}>
                      <X size={12} color={tw.slate400} />
                    </Pressable>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          <View>
            <View style={[styles.between, { paddingHorizontal: 16, marginBottom: 20 }]}>
              <Text heading style={{ fontSize: 20, lineHeight: 28, fontWeight: "800", letterSpacing: -0.5, color: tw.slate900 }}>Lowest Price Ever!</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: accent }}>See All</Text>
                <ChevronRight size={16} color={accent} />
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 16 }}>
              {loading && !cheapest.length
                ? [0, 1, 2, 3].map((i) => <Skeleton key={i} style={{ width: 130, height: 208, borderRadius: 24 }} />)
                : cheapest.map((p) => <ProductCard key={p.id} product={p} width={130} />)}
            </ScrollView>
          </View>
        </ScrollView>
      )}
      <MiniCart />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: "#F5F7F8", borderBottomWidth: 1, borderBottomColor: tw.slate200, ...shadow.sm },
  field: { flex: 1, height: 48, flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 12, borderRadius: 24, borderWidth: 1, borderColor: tw.slate100, backgroundColor: tw.slate50 },
  input: { flex: 1, height: 48, paddingVertical: 0, paddingLeft: 12, paddingRight: 4, fontSize: 15, color: tw.slate800 },
  clear: { padding: 4, borderRadius: 999, backgroundColor: tw.slate200, marginRight: 4 },
  mic: { padding: 6, borderRadius: 999, marginRight: -4 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  noneIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: tw.slate50, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  recent: { paddingHorizontal: 16, marginBottom: 16, fontSize: 10, lineHeight: 15, fontWeight: "800", letterSpacing: 2, color: tw.slate400 },
  chip: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: tw.slate200, backgroundColor: "#ffffff", ...shadow.sm },
  chipIcon: { width: 20, height: 20, borderRadius: 6, alignItems: "center", justifyContent: "center" },
});
