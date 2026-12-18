// Information cards the admin places on a service page (web renderBlockContent).
import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Files, Info, ShieldCheck, Star, Tag, X } from "lucide-react-native";
import { useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { H } from "../../components/services/ui";
import { AppImage, resolveMediaUrl, Text } from "../../components/ui";

const NAVY = "#0F2942";
const INK = "#314158";
const open = (url) => Linking.openURL(resolveMediaUrl(url)).catch(() => {});

const Box = ({ title, children, style, gap = 12 }) => (
  <View style={[styles.box, style]}>
    {title ? <Text heading style={[styles.title, { marginBottom: gap }]}>{title}</Text> : null}
    {children}
  </View>
);

const Bullets = ({ items, color, children }) => (
  <View style={{ gap: 10 }}>
    {items.map((item, i) => (
      <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.dot, { backgroundColor: color }]}>{children}</View>
        <Text style={{ flex: 1, fontSize: 12, lineHeight: 18, color: INK }}>{String(item?.title || item)}</Text>
      </View>
    ))}
  </View>
);

function Steps({ data }) {
  return (
    <Box title={data.title || "Our Process"} gap={14}>
      {data.steps.map((raw, i) => {
        const step = typeof raw === "object" ? raw : { title: raw };
        const last = i === data.steps.length - 1;
        return (
          <View key={i} style={{ flexDirection: "row", gap: 14 }}>
            <View style={{ alignItems: "center" }}>
              <View style={styles.number}><Text style={{ fontSize: 12, fontWeight: "700", color: "#fff" }}>{i + 1}</Text></View>
              {last ? null : <View style={{ flex: 1, width: 1.5, minHeight: 26, marginVertical: 4, backgroundColor: H.border }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 16 }}>
              <Text heading style={{ fontSize: 12, lineHeight: 16.5, fontWeight: "700", color: NAVY }}>{step.title}</Text>
              {step.desc ? <Text style={{ marginTop: 4, fontSize: 11.5, lineHeight: 18.7, color: INK }}>{step.desc}</Text> : null}
              {step.imageUrl ? <AppImage src={step.imageUrl} width={80} style={{ width: 80, height: 80, marginTop: 8, borderRadius: 8 }} /> : null}
            </View>
          </View>
        );
      })}
    </Box>
  );
}

function Reviews({ data, service }) {
  const rating = Number(service.rating) || 0;
  const list = service.reviewList.filter((r) => r.rating >= (data.minRating || 1)).slice(0, data.showCount || 5);
  if (!rating && !list.length) return null;
  const star = (on, size) => <Star size={size} color={on ? "#ffb900" : "#d1d5dc"} fill={on ? "#ffb900" : "none"} />;
  return (
    <Box title="Customer Reviews">
      {rating > 0 ? (
        <View style={styles.score}>
          <Text style={{ fontSize: 24, lineHeight: 30, fontWeight: "900", color: "#fe9a00" }}>{rating}</Text>
          <View>
            <View style={{ flexDirection: "row", gap: 2 }}>{[1, 2, 3, 4, 5].map((s) => <View key={s}>{star(s <= Math.round(rating), 12)}</View>)}</View>
            <Text style={{ marginTop: 2, fontSize: 9, fontWeight: "600", color: H.muted }}>{service.reviewCount ? `${service.reviewCount} reviews` : "Rating"}</Text>
          </View>
        </View>
      ) : null}
      {list.map((r, i) => (
        <View key={i} style={{ paddingVertical: 8, borderBottomWidth: i < list.length - 1 ? 1 : 0, borderBottomColor: H.border }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: H.text }}>{r.userName || r.name || "Customer"}</Text>
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#ffb900" }}>{r.rating}★</Text>
          </View>
          {r.comment ? <Text style={{ marginTop: 4, fontSize: 11.5, lineHeight: 17, color: H.sub }}>{r.comment}</Text> : null}
        </View>
      ))}
    </Box>
  );
}

function Lightbox({ images, start, onClose }) {
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(start);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.9)" }}>
        <AppImage src={images[index]} width={width} contentFit="contain" placeholderType="none" style={{ width: width - 32, height: height * 0.7 }} />
        <Text style={{ marginTop: 16, fontSize: 12, fontWeight: "600", color: "rgba(255,255,255,0.6)" }}>{index + 1} / {images.length}</Text>
        {index > 0 ? <Pressable accessibilityLabel="Previous photo" onPress={() => setIndex(index - 1)} style={[styles.arrow, { left: 16 }]}><ChevronLeft size={26} color="#fff" /></Pressable> : null}
        {index < images.length - 1 ? <Pressable accessibilityLabel="Next photo" onPress={() => setIndex(index + 1)} style={[styles.arrow, { right: 16 }]}><ChevronRight size={26} color="#fff" /></Pressable> : null}
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[styles.arrow, { top: 56, right: 24, backgroundColor: "rgba(255,255,255,0.1)" }]}><X size={22} color="#fff" /></Pressable>
      </Pressable>
    </Modal>
  );
}

function Gallery({ data }) {
  const [at, setAt] = useState(-1);
  const images = data.images;
  const size = (useWindowDimensions().width - 28 - 34 - 20) / 3 - 0.1;
  return (
    <Box title={data.title || "Gallery"}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {images.slice(0, 6).map((src, i) => (
          <Pressable key={i} onPress={() => setAt(i)} style={{ width: size, height: size, borderRadius: 8, overflow: "hidden", backgroundColor: "#f3f4f6" }}>
            <AppImage src={src} width={110} style={StyleSheet.absoluteFill} />
            {i === 5 && images.length > 6 ? <View style={styles.more}><Text style={{ fontSize: 16, fontWeight: "900", color: "#fff" }}>+{images.length - 5}</Text></View> : null}
          </Pressable>
        ))}
      </View>
      {at >= 0 ? <Lightbox images={images} start={at} onClose={() => setAt(-1)} /> : null}
    </Box>
  );
}

function Faqs({ data }) {
  const [shown, setShown] = useState(null);
  return (
    <Box title={data.title || "FAQ"} gap={10}>
      <View style={{ gap: 6 }}>
        {data.faqs.map((faq, i) => (
          <View key={i} style={{ borderWidth: 1, borderColor: H.border, borderRadius: 8 }}>
            <Pressable onPress={() => setShown(shown === i ? null : i)} accessibilityState={{ expanded: shown === i }} style={styles.question}>
              <Text style={{ flex: 1, fontSize: 12, lineHeight: 16.5, fontWeight: "500", color: NAVY }}>{faq.question}</Text>
              <ChevronDown size={14} color={NAVY} style={{ transform: [{ rotate: shown === i ? "180deg" : "0deg" }] }} />
            </Pressable>
            {shown === i ? <Text style={styles.answer}>{faq.answer}</Text> : null}
          </View>
        ))}
      </View>
    </Box>
  );
}

const RATE_ICONS = { book: BookOpen, info: Info, tag: Tag };

function Block({ type, data, service }) {
  const list = (value) => Array.isArray(value) && value.length > 0;
  switch (type) {
    case "whats_included":
      return list(data.items) ? <Box title={data.title || "What's Included"}><Bullets items={data.items} color="#10b981"><Check size={12} color="#fff" strokeWidth={3} /></Bullets></Box> : null;
    case "whats_not_included":
      return list(data.items) ? <Box title={data.title || "Not Included"}><Bullets items={data.items} color={H.red}><X size={12} color="#fff" strokeWidth={3} /></Bullets></Box> : null;
    case "please_note":
      return list(data.notes) ? (
        <Box title={data.title || "Before You Book"} style={{ backgroundColor: "#FEF9EE", borderColor: "rgba(253,230,138,0.6)" }}>
          <Bullets items={data.notes} color="#E58E26"><Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#fff" }}>i</Text></Bullets>
        </Box>
      ) : null;
    case "process":
    case "how_it_works":
      return list(data.steps) ? <Steps data={data} /> : null;
    case "warranty":
      if (!data.description && !data.duration && !data.title) return null;
      return (
        <Box>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <View style={[styles.number, { backgroundColor: "#fff7ed" }]}><ShieldCheck size={16} color="#f54900" /></View>
            <Text heading style={styles.title}>{data.title || `${data.duration || ""} Warranty`}</Text>
          </View>
          {data.title && data.duration ? <Text style={styles.warranty}>{data.duration} Warranty</Text> : null}
          {data.description ? <Text style={styles.text}>{data.description}</Text> : null}
        </Box>
      );
    case "reviews":
      return <Reviews data={data} service={service} />;
    case "before_after":
      if (!data.beforeImage && !data.afterImage) return null;
      return (
        <Box title={data.title}>
          <View style={{ flexDirection: "row", gap: 14 }}>
            {[["Before", data.beforeImage, "rgba(0,0,0,0.7)"], ["After", data.afterImage, "rgba(0,166,62,0.9)"]].filter((x) => x[1]).map(([label, src, color]) => (
              <View key={label} style={{ flex: 1, aspectRatio: 1, borderRadius: 8, overflow: "hidden" }}>
                <AppImage src={src} width={180} style={StyleSheet.absoluteFill} />
                <Text style={[styles.tag, { backgroundColor: color }]}>{label}</Text>
              </View>
            ))}
          </View>
        </Box>
      );
    case "heading_text":
      return data.heading || data.text ? <Box title={data.heading} gap={8}>{data.text ? <Text style={styles.text}>{data.text}</Text> : null}</Box> : null;
    case "image_gallery":
      return list(data.images) ? <Gallery data={data} /> : null;
    case "faq":
      return list(data.faqs) ? <Faqs data={data} /> : null;
    case "rate_card": {
      const link = data.linkUrl || data.pdfUrl;
      const Icon = RATE_ICONS[data.iconType] || Files;
      return (
        <Pressable disabled={!link} onPress={() => open(link)} style={[styles.box, { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }]}>
          {data.iconUrl ? <AppImage src={data.iconUrl} contentFit="contain" placeholderType="none" style={{ width: 20, height: 20 }} /> : <Icon size={20} color={INK} />}
          <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: NAVY }}>{data.title || data.linkLabel || "Learn more about this service"}</Text>
          <ChevronRight size={16} color="#90a1b9" />
        </Pressable>
      );
    }
    case "brands": {
      const brands = [data.items, data.brandTitles, data.brandIds].find(list);
      return brands ? (
        <Box title={data.title || "Brands We Service"}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {brands.map((b, i) => <Text key={i} style={styles.brand}>{typeof b === "object" ? b.title || b.name : b}</Text>)}
          </View>
        </Box>
      ) : null;
    }
    case "comparison":
      return (
        <Box title={data.title || "Compare Plans"}>
          <Pressable disabled={!data.linkUrl} onPress={() => open(data.linkUrl)} style={styles.compare}>
            <Text style={{ flex: 1, fontSize: 12, fontWeight: data.linkUrl ? "700" : "500", color: data.linkUrl ? "#4f39f6" : H.sub }}>{data.linkLabel || (data.linkUrl ? "View Comparison" : "Detailed plan comparison available")}</Text>
            {data.linkUrl ? <Text style={{ fontSize: 12, fontWeight: "700", color: "#4f39f6" }}>→</Text> : null}
          </Pressable>
        </Box>
      );
    case "offer_image":
      return data.imageUrl ? (
        <Box title={data.title || data.altText}>
          <Pressable disabled={!data.linkUrl} onPress={() => open(data.linkUrl)} style={{ alignItems: "center" }}>
            <AppImage src={data.imageUrl} width={320} style={{ width: "100%", maxWidth: 320, height: 200, borderRadius: 8 }} />
          </Pressable>
        </Box>
      ) : null;
    default:
      return null;
  }
}

/** The web lays the cards out in two columns stacked on a phone: the 1st, 3rd… then the 2nd, 4th… */
export default function ServiceBlocks({ blocks, service }) {
  const shown = blocks.filter((b) => b.isVisible && b.blockType !== "banner_slider");
  const ordered = [...shown.filter((_, i) => i % 2 === 0), ...shown.filter((_, i) => i % 2)];
  return ordered.map((b, i) => <Block key={b._id || i} type={b.blockType} data={b.data || {}} service={service} />);
}

const styles = StyleSheet.create({
  box: { padding: 16, borderWidth: 1, borderColor: H.border, borderRadius: 8, backgroundColor: "#fff", boxShadow: "0px 4px 20px rgba(17,24,39,0.02)" },
  title: { fontSize: 14, lineHeight: 20, fontWeight: "700", letterSpacing: -0.35, color: NAVY },
  text: { fontSize: 12, lineHeight: 19.5, color: "#45556c" },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: NAVY },
  score: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, marginBottom: 4, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
  arrow: { position: "absolute", width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.4)" },
  more: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.6)" },
  question: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  answer: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, borderTopWidth: 1, borderTopColor: "#f3f4f6", fontSize: 11, lineHeight: 17.9, color: "#45556c" },
  warranty: { alignSelf: "flex-start", marginBottom: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, overflow: "hidden", backgroundColor: "#fff7ed", fontSize: 12, fontWeight: "600", color: "#ca3500" },
  tag: { position: "absolute", top: 8, right: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: "hidden", fontSize: 10, fontWeight: "800", textTransform: "uppercase", color: "#fff" },
  brand: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "rgba(139,92,246,0.25)", backgroundColor: "#F6F2FE", fontSize: 12, fontWeight: "600", color: "#7c3aed" },
  compare: { flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 8, borderWidth: 1, borderColor: H.border, backgroundColor: H.card },
});
