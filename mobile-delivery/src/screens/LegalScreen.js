// Port of DeliveryV2 TermsAndConditionsV2 / PrivacyPolicyV2 / RefundPolicyV2 / ShippingPolicyV2 /
// CancellationPolicyV2: GET /food/pages/:key?role=delivery rendered under a back header.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { getPage } from "../api/delivery";
import HtmlBlocks from "../components/HtmlBlocks";
import { Page, SLATE, Text } from "../components/kit";
import { colors } from "../theme/tokens";

const formatDate = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : "January 1, 2024";
};

export default function LegalScreen({ pageKey, title, loadingText }) {
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");

  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => getPage(pageKey).then((page) => {
    setContent(page?.content || "");
    setUpdatedAt(page?.updatedAt || "");
  }), [pageKey]);

  useEffect(() => {
    load().catch(() => {}).finally(() => setLoading(false));
  }, [load]);

  const refresh = () => {
    setRefreshing(true);
    load().catch(() => {}).finally(() => setRefreshing(false));
  };

  return (
    <Page title={title} backTo="/" refreshing={refreshing} onRefresh={refresh} contentStyle={{ paddingHorizontal: 20, paddingTop: 20 }}>
      {loading ? (
        <View style={{ alignItems: "center", paddingVertical: 80 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={{ color: SLATE[500], marginTop: 16 }}>{loadingText || "Loading..."}</Text>
        </View>
      ) : (
        <>
          {content ? <HtmlBlocks html={content} /> : <Text style={{ color: SLATE[500] }}>No content available.</Text>}
          {updatedAt ? (
            <View style={{ marginTop: 48, paddingTop: 24, borderTopWidth: 1, borderTopColor: SLATE[100] }}>
              <Text style={{ fontSize: 12, fontStyle: "italic", color: SLATE[400] }}>Last updated: {formatDate(updatedAt)}</Text>
            </View>
          ) : null}
        </>
      )}
    </Page>
  );
}
