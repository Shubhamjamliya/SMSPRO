// Web construction/user/components/WeeklySummaryCard.jsx: the same figures as the weekly
// notification, worked out live. Stays hidden if they cannot be loaded.
import { CalendarDays } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import constructionApi, { fullMoney } from "../../api/construction";
import { AppImage, Text } from "../ui";
import { openUrl } from "./follow";
import { S, shortDate } from "./ui";

export default function WeeklySummaryCard({ projectId }) {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    let live = true;
    constructionApi.getProjectWeekly(projectId)
      .then((result) => { if (live) setSummary(result); })
      .catch(() => {});
    return () => { live = false; };
  }, [projectId]);

  if (!summary) return null;
  const { money, nextStage } = summary;
  const percent = Math.max(0, Math.min(100, Number(summary.percentComplete) || 0));

  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <CalendarDays size={16} color="#fe9a00" />
          <Text heading style={styles.title}>This week</Text>
        </View>
        <Text style={styles.title}>{summary.percentComplete}% complete</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>

      <View style={{ marginTop: 12, gap: 4 }}>
        {summary.stagesThisWeek?.length ? (
          summary.stagesThisWeek.map((s) => (
            <View key={s.name} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <Text style={[styles.text, { flexShrink: 1 }]}>{s.name}</Text>
              <Text style={[styles.text, { color: S[500] }]}>{String(s.status || "").replaceAll("_", " ")}</Text>
            </View>
          ))
        ) : (
          <Text style={[styles.text, { color: S[500] }]}>No stage updates in the last 7 days.</Text>
        )}
      </View>

      {summary.photos?.length ? (
        <View style={{ marginTop: 12 }}>
          <Text style={[styles.text, { color: S[500] }]}>{summary.photoCount} new photo{summary.photoCount === 1 ? "" : "s"}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 4 }}>
            {summary.photos.map((photo, index) => (
              <Pressable key={index} accessibilityRole="imagebutton" accessibilityLabel={photo.caption || "Site photo"} onPress={() => openUrl(photo.url)} style={styles.photo}>
                <AppImage placeholderType="none" src={photo.url} width={160} contentFit="cover" style={{ width: "100%", height: "100%" }} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.grid}>
        {[["Paid in", money?.paidIn], ["Held safely", money?.held], ["Released", money?.released], ["Still to pay", money?.balance]].map(([label, value]) => (
          <View key={label} style={styles.cell}>
            <Text style={[styles.text, { color: S[500] }]}>{label}</Text>
            <Text style={[styles.text, { fontWeight: "700", color: S[900] }]}>{fullMoney(value)}</Text>
          </View>
        ))}
      </View>

      {summary.awaitingYou?.length ? (
        <Text style={[styles.text, { marginTop: 12, fontWeight: "700", color: "#bb4d00" }]}>Waiting for your approval: {summary.awaitingYou.join(", ")}</Text>
      ) : null}
      {(summary.delayed || []).map((s) => (
        <Text key={s.name} style={[styles.text, { marginTop: 8, color: "#e7000b" }]}>{s.name} is late (was due {shortDate(s.targetDate)})</Text>
      ))}
      {nextStage ? (
        <Text style={[styles.text, { marginTop: 8, color: S[500] }]}>
          Next: {nextStage.name}{nextStage.targetDate ? `, due ${shortDate(nextStage.targetDate)}` : ""}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16 },
  title: { fontSize: 14, lineHeight: 20, fontWeight: "900", color: S[900] },
  text: { fontSize: 13, lineHeight: 19, color: S[700] },
  track: { marginTop: 8, height: 8, borderRadius: 999, overflow: "hidden", backgroundColor: S[100] },
  fill: { height: "100%", borderRadius: 999, backgroundColor: "#00bc7d" },
  photo: { width: 64, height: 64, borderRadius: 8, overflow: "hidden", backgroundColor: S[100] },
  grid: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { flexBasis: "47%", flexGrow: 1, borderRadius: 8, backgroundColor: S[50], paddingHorizontal: 12, paddingVertical: 8 },
});
