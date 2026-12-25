// Web construction/shared/QuoteChanges.jsx and QuoteScope.jsx.
import { StyleSheet, View } from "react-native";
import { fullMoney } from "../../api/construction";
import { Text } from "../ui";
import { S } from "./ui";

const show = (value, kind) => {
  if (value == null) return "—";
  if (kind === "money") return fullMoney(value);
  if (kind === "days") return `${value} days`;
  return `${value}%`;
};

/** "4 t × ₹60,000" for one side of a changed line. */
const lineText = (line) => `${line.quantity} ${line.unit} × ${fullMoney(line.rate)}${line.specification ? ` (${line.specification})` : ""}`;

function Change({ label, from, to }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 }}>
      <Text style={[styles.text, { flexShrink: 1 }]}>{label}</Text>
      <Text style={styles.text}>
        <Text style={[styles.text, { color: S[500] }]}>{from}</Text> → <Text style={[styles.text, { fontWeight: "600" }]}>{to}</Text>
      </Text>
    </View>
  );
}

const Line = ({ lead, color, children }) => (
  <Text style={styles.text}>
    {lead ? <Text style={[styles.text, { fontWeight: "600", color: color || S[800] }]}>{lead} </Text> : null}
    {children}
  </Text>
);

/** What differs from the quotation the customer saw before this one. Renders nothing on a first quotation. */
export function QuoteChanges({ changes, style }) {
  if (!changes) return null;
  const { lines = { changed: [], added: [], removed: [] }, fields = [], stages = [] } = changes;
  const difference = Math.round((changes.priceTo - changes.priceFrom) * 100) / 100;

  return (
    <View style={[styles.changes, style]}>
      <Text style={[styles.text, { fontWeight: "700" }]}>What changed{changes.previousNumber ? ` since ${changes.previousNumber}` : ""}</Text>
      <View style={{ marginTop: 8, gap: 6 }}>
        {difference !== 0 ? (
          <Change label={`Total (${difference > 0 ? "+" : "−"}${fullMoney(Math.abs(difference))})`} from={fullMoney(changes.priceFrom)} to={fullMoney(changes.priceTo)} />
        ) : (
          <Line>The total is unchanged.</Line>
        )}
        {lines.changed.map((c, i) => <Change key={`c${i}`} label={c.description} from={lineText(c.from)} to={lineText(c.to)} />)}
        {lines.added.map((l, i) => <Line key={`a${i}`} lead="Added:" color="#007a55">{l.description} · {lineText(l)} = {fullMoney(l.amount)}</Line>)}
        {lines.removed.map((l, i) => <Line key={`r${i}`} lead="Removed:" color="#c10007">{l.description} · {fullMoney(l.amount)}</Line>)}
        {fields.map((f) => <Change key={f.label} label={f.label} from={show(f.from, f.kind)} to={show(f.to, f.kind)} />)}
        {stages.map((s) => <Change key={s.name} label={`Payment stage: ${s.name}`} from={show(s.from)} to={show(s.to)} />)}
        {[["inclusions", "Included"], ["exclusions", "Not included"]].flatMap(([key, title]) => [
          ...(changes[key]?.added || []).map((item) => <Line key={`${key}+${item}`} lead={`${title}, added:`}>{item}</Line>),
          ...(changes[key]?.removed || []).map((item) => <Line key={`${key}-${item}`} lead={`${title}, removed:`}>{item}</Line>),
        ])}
        {changes.scopeChanged ? <Line>The scope of work was reworded.</Line> : null}
        {changes.termsChanged ? <Line>The terms were changed.</Line> : null}
      </View>
      {!changes.itemised ? <Text style={[styles.text, { marginTop: 8, color: S[500] }]}>Items cannot be compared one by one for a lump-sum quotation.</Text> : null}
    </View>
  );
}

const LISTS = [
  ["inclusions", "Included", "✓", "#009966"],
  ["exclusions", "Not included", "✕", "#fb2c36"],
];

/** What the price covers and what it does not. Renders nothing when neither was written. */
export function QuoteScope({ inclusions = [], exclusions = [], style }) {
  const values = { inclusions: inclusions || [], exclusions: exclusions || [] };
  if (!values.inclusions.length && !values.exclusions.length) return null;

  return (
    <View style={[styles.scope, style]}>
      {LISTS.filter(([key]) => values[key].length).map(([key, title, mark, tone]) => (
        <View key={key}>
          <Text style={[styles.text, { fontWeight: "700", color: S[900] }]}>{title}</Text>
          <View style={{ marginTop: 4, gap: 2 }}>
            {values[key].map((item, index) => (
              <View key={index} style={{ flexDirection: "row", gap: 8 }}>
                <Text style={[styles.text, { color: tone }]}>{mark}</Text>
                <Text style={[styles.text, { flex: 1 }]}>{item}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 13, lineHeight: 19, color: S[800] },
  changes: { borderRadius: 12, borderWidth: 1, borderColor: "#fee685", backgroundColor: "rgba(255,251,235,0.6)", padding: 12 },
  scope: { gap: 12, borderRadius: 12, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 16 },
});
