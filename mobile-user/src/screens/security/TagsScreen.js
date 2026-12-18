// Web modules/security/pages/Assets.jsx. `?type=vehicle|person|item` opens one tab.
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, Plus, QrCode, ScanLine } from "lucide-react-native";
import { View } from "react-native";
import { securityApi, timeAgo } from "../../api/security";
import { useLoad } from "../../components/kit";
import { AssetLine, TagState } from "../../components/security/parts";
import { AddButton, Button, Card, Empty, ErrorState, ListSkeleton, SecPage, Segmented, T, Tx, TypeIcon } from "../../components/security/ui";
import useFocusReload from "../../hooks/useFocusReload";

const TABS = [
  { value: "all", label: "All" },
  { value: "vehicle", label: "Vehicles" },
  { value: "person", label: "Family" },
  { value: "item", label: "Items" },
];

export default function TagsScreen() {
  const { type } = useLocalSearchParams();
  const tab = TABS.find((t) => t.value === type) || TABS[0];
  const all = tab.value === "all";
  const { data: assets, refreshing, error, reload, refresh } = useLoad(() => securityApi.listAssets(), [], { silent: true });
  useFocusReload(reload);
  const of = (value) => (assets || []).filter((a) => value === "all" || a.type === value);
  const visible = of(tab.value);
  const add = () => router.push(`/security/tags/new${all ? "" : `?type=${tab.value}`}`);

  return (
    <SecPage nav title="My tags" subtitle="Everything you've protected with a QR" backTo="/security" right={<AddButton icon={Plus} onPress={add} />} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Segmented value={tab.value} onChange={(v) => router.setParams({ type: v === "all" ? undefined : v })} options={TABS.map((t) => ({ ...t, count: assets ? of(t.value).length : undefined }))} />
      </View>
      <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 12 }}>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !assets ? (
          <ListSkeleton rows={4} />
        ) : !visible.length ? (
          <Empty
            icon={QrCode}
            title={all ? "Nothing protected yet" : `No ${tab.label.toLowerCase()} yet`}
            text="Add something, print its QR sticker, and anyone who scans it can alert you — without seeing your number."
            action={<Button icon={Plus} onPress={add} style={{ height: 44 }}>Add your first</Button>}
          />
        ) : (
          visible.map((a) => (
            <Card key={a.id} onPress={() => router.push(`/security/tags/${a.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
              <TypeIcon asset={a} size={48} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Tx s={15} w="700" numberOfLines={1} style={{ flexShrink: 1 }}>{a.label}</Tx>
                  <TagState tag={a.tag} />
                </View>
                <AssetLine asset={a} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                  <ScanLine size={12} color={T.soft} />
                  <Tx s={11.5} c={T.soft}>{a.tag?.scanCount ? `${a.tag.scanCount} scan${a.tag.scanCount > 1 ? "s" : ""} · last ${timeAgo(a.tag.lastScannedAt)}` : "Not scanned yet"}</Tx>
                </View>
              </View>
              <ChevronRight size={18} color={T.soft} />
            </Card>
          ))
        )}
      </View>
    </SecPage>
  );
}
