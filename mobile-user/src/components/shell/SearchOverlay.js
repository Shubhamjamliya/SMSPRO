// Port of components/user/SearchOverlay.jsx: full-screen food search opened through
// useSearchOverlay().openSearch(). Loaded restaurants match as you type; dishes come from the server.
import { router } from "expo-router";
import { Clock, Mic, Search, X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getRestaurants } from "../../api";
import { useAppLocation } from "../../context/LocationContext";
import { useSearchOverlay } from "../../context/SearchOverlayContext";
import { filterRestaurantsBySearch, restaurantToSuggestion, sanitizeSearchQuery, useUnifiedSearch } from "../../lib/foodSearch";
import { KEYS, store } from "../../storage";
import { tw } from "../../theme/tokens";
import AppImage from "../ui/AppImage";
import { inputFont } from "../ui/primitives";
import Text from "../ui/Text";
import { useVoiceSearch } from "./useVoiceSearch";

const ORANGE = "#FF6A00";
const GAP = 12;
const LIMIT = 18;
const CATALOG_TTL_MS = 5 * 60 * 1000;
const catalogCache = new Map(); // zone -> {list, at}

function useCatalog(zoneId) {
  const key = String(zoneId || "all");
  const [state, setState] = useState(() => ({ key, list: catalogCache.get(key)?.list || null }));
  useEffect(() => {
    let active = true;
    const cached = catalogCache.get(key);
    const ready = cached && Date.now() - cached.at < CATALOG_TTL_MS;
    (ready ? Promise.resolve(cached.list) : getRestaurants({ ...(zoneId ? { zoneId } : {}), limit: 200 }).then((res) => res?.data?.restaurants || []))
      .then((list) => {
        if (!ready) catalogCache.set(key, { list, at: Date.now() });
        return list;
      })
      .catch(() => [])
      .then((list) => active && setState({ key, list }));
    return () => {
      active = false;
    };
  }, [key, zoneId]);
  return state.key === key && state.list ? { list: state.list, loading: false } : { list: [], loading: true };
}

function useResults({ term, query }) {
  const { location, zoneId } = useAppLocation();
  const catalog = useCatalog(zoneId);
  const remote = useUnifiedSearch(query, { zoneId, lat: location?.latitude, lng: location?.longitude, limit: LIMIT });
  // Dishes first, then loaded restaurants, then restaurants only the server knows.
  const items = useMemo(() => {
    const local = (term ? filterRestaurantsBySearch(catalog.list, term).slice(0, LIMIT) : catalog.list.slice(0, 24)).map(restaurantToSuggestion).filter(Boolean);
    if (!term) return local;
    const dishes = remote.suggestions.filter((s) => s.type === "dish");
    const others = remote.suggestions.filter((s) => s.type !== "dish");
    const seen = new Set();
    return [...dishes, ...local, ...others].filter((s) => !seen.has(`${s.type}:${s.id}`) && seen.add(`${s.type}:${s.id}`)).slice(0, LIMIT);
  }, [term, catalog.list, remote.suggestions]);
  return { items, searching: term ? remote.loading : false, loading: term ? remote.loading : catalog.loading };
}

function SearchOverlay({ onClose, value, onChange }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const inputRef = useRef(null);
  const [recent, setRecent] = useState([]);
  const { isListening, startListening, stopListening } = useVoiceSearch((text) => {
    onChange(text);
    saveRecent(text);
  });
  const term = sanitizeSearchQuery(value);
  const { items, searching, loading } = useResults({ term, query: value });

  useEffect(() => {
    store.get(KEYS.recentSearches, []).then((saved) => Array.isArray(saved) && setRecent(saved.filter((s) => typeof s === "string" && s.trim()).slice(0, 8)));
  }, []);

  function saveRecent(text) {
    const clean = sanitizeSearchQuery(text);
    if (!clean) return;
    setRecent((prev) => {
      const next = [clean, ...prev.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      store.set(KEYS.recentSearches, next);
      return next;
    });
  }

  const close = () => {
    stopListening();
    onClose();
  };
  const goToResults = (text) => {
    const clean = sanitizeSearchQuery(text);
    if (!clean) return;
    saveRecent(clean);
    close();
    router.push({ pathname: "/food/search", params: { q: clean } });
  };

  const cell = Math.floor((width - 32 - GAP * 2) / 3);
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: "#ffffff" }}>
        <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
          <View style={styles.box}>
            <Search size={20} color="#6a7282" />
            <TextInput
              ref={inputRef}
              autoFocus
              value={value}
              onChangeText={onChange}
              onSubmitEditing={() => goToResults(value)}
              returnKeyType="search"
              placeholder="Search restaurants, dishes, cuisines..."
              placeholderTextColor={tw.gray500}
              style={[styles.input, inputFont]}
            />
            <Pressable accessibilityLabel="Voice search" hitSlop={8} onPress={isListening ? stopListening : startListening}>
              <Mic size={20} color={isListening ? ORANGE : tw.gray400} />
            </Pressable>
          </View>
          <Pressable accessibilityLabel="Close search" onPress={close} style={styles.close}>
            <X size={20} color={tw.gray700} />
          </Pressable>
        </View>
        <FlatList
          data={items}
          keyExtractor={(s) => `${s.type}-${s.id}`}
          numColumns={3}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={{ gap: GAP, marginBottom: GAP }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={
            <>
              {term ? null : (
                <View style={{ marginBottom: 24 }}>
                  <View style={styles.recentHead}>
                    <Clock size={16} color={ORANGE} />
                    <Text heading style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: tw.gray700 }}>Recent Searches</Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {recent.map((text) => (
                      <Pressable
                        key={text}
                        onPress={() => {
                          onChange(text);
                          inputRef.current?.focus();
                        }}
                        style={styles.recent}
                      >
                        <Clock size={12} color={ORANGE} />
                        <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "500", color: tw.gray700 }}>{text}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              <Text heading style={styles.title}>
                {term ? `Search Results (${items.length})${searching ? "…" : ""}` : "Popular near you"}
              </Text>
            </>
          }
          ListEmptyComponent={
            <View style={{ alignItems: "center", paddingVertical: 48 }}>
              {loading ? <ActivityIndicator size={48} color={tw.gray300} /> : <Search size={48} color={tw.gray300} />}
              <Text style={styles.emptyTitle}>{loading ? "Loading..." : term ? `No restaurants found for "${term}"` : "No restaurants found"}</Text>
              {loading ? null : (
                <Text style={{ marginTop: 8, fontSize: 14, textAlign: "center", color: tw.gray500 }}>
                  {term ? "Try a restaurant name, dish, cuisine, or category" : "Check back soon for popular picks near you"}
                </Text>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => goToResults(item.name)} style={{ width: cell, alignItems: "center", gap: 8 }}>
              <View style={[styles.circle, { width: cell, height: cell, borderRadius: cell / 2 }]}>
                <View style={styles.circleImage}>
                  {item.image ? <AppImage src={item.image} width={cell} style={StyleSheet.absoluteFill} /> : <Search size={20} color={tw.gray400} />}
                </View>
              </View>
              <View style={{ paddingHorizontal: 4, alignItems: "center" }}>
                <Text numberOfLines={2} style={styles.name}>{item.name}</Text>
                {item.subtitle ? <Text numberOfLines={1} style={{ fontSize: 10, lineHeight: 15, textAlign: "center", color: tw.gray400 }}>{item.subtitle}</Text> : null}
                {item.type === "dish" ? <Text style={styles.dish}>DISH</Text> : null}
              </View>
            </Pressable>
          )}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Mounted once in the root layout (web: SearchOverlayProvider in UserLayout.jsx).
export function SearchOverlayHost() {
  const { isSearchOpen, searchValue, setSearchValue, closeSearch } = useSearchOverlay();
  return isSearchOpen ? <SearchOverlay onClose={closeSearch} value={searchValue} onChange={setSearchValue} /> : null;
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: tw.gray100 },
  box: {
    flex: 1, height: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16,
    borderRadius: 24, borderWidth: 1, borderColor: tw.gray200, backgroundColor: "#ffffff",
  },
  input: { flex: 1, height: 46, padding: 0, fontSize: 16, color: tw.gray900 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  recentHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  recent: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 99, borderWidth: 1, borderColor: "#ffc9c9", backgroundColor: "#fef2f2",
  },
  title: { fontSize: 18, lineHeight: 28, fontWeight: "700", marginBottom: 16, color: tw.gray900 },
  emptyTitle: { marginTop: 16, fontSize: 16, lineHeight: 24, fontWeight: "600", textAlign: "center", color: tw.gray600 },
  circle: { padding: 4, backgroundColor: "#ffffff", boxShadow: "0px 4px 6px -1px rgba(0,0,0,0.1), 0px 2px 4px -2px rgba(0,0,0,0.1)" },
  circleImage: { flex: 1, borderRadius: 999, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: tw.gray100 },
  name: { fontSize: 12, lineHeight: 16, fontWeight: "600", textAlign: "center", color: tw.gray800 },
  dish: { marginTop: 2, fontSize: 9, lineHeight: 13, fontWeight: "700", letterSpacing: 0.3, color: ORANGE },
});
