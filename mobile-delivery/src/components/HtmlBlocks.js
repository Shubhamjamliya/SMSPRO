// Renders the admin CMS HTML (policy pages) as native text blocks: headings, paragraphs and list
// items. Inline formatting is dropped; the web shows the same content in a Tailwind `prose` block.
import { View } from "react-native";
import { SLATE, Text } from "./kit";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…" };

const decode = (text) =>
  text
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);

export function htmlToBlocks(html) {
  const blocks = [];
  const source = String(html || "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n");
  const re = /<(h[1-6]|p|li|div|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;
  let last = 0;
  const pushText = (type, raw) => {
    const text = decode(raw.replace(/<[^>]+>/g, "")).replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").trim();
    if (text) blocks.push({ type, text });
  };
  while ((match = re.exec(source))) {
    if (match.index > last) pushText("p", source.slice(last, match.index));
    pushText(match[1].toLowerCase(), match[2]);
    last = re.lastIndex;
  }
  if (last < source.length) pushText("p", source.slice(last));
  return blocks;
}

const HEADING_SIZES = { h1: 22, h2: 19, h3: 17, h4: 16, h5: 15, h6: 14 };

export default function HtmlBlocks({ html }) {
  const blocks = htmlToBlocks(html);
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((b, i) => {
        if (HEADING_SIZES[b.type]) {
          return (
            <Text key={i} style={{ fontSize: HEADING_SIZES[b.type], fontWeight: "700", color: SLATE[900], marginTop: i ? 8 : 0 }}>
              {b.text}
            </Text>
          );
        }
        if (b.type === "li") {
          return (
            <View key={i} style={{ flexDirection: "row", gap: 8, paddingLeft: 4 }}>
              <Text style={{ color: SLATE[700], lineHeight: 22 }}>•</Text>
              <Text style={{ flex: 1, color: SLATE[700], lineHeight: 22 }}>{b.text}</Text>
            </View>
          );
        }
        return (
          <Text key={i} style={{ color: SLATE[700], lineHeight: 22, fontStyle: b.type === "blockquote" ? "italic" : "normal" }}>
            {b.text}
          </Text>
        );
      })}
    </View>
  );
}
