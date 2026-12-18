// The project conversation (web construction/shared/MessageThread.jsx). System notes sit between the
// messages in the order things happened; a retracted message stays visible as retracted.
import { Info, Paperclip, Send, X } from "lucide-react-native";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import constructionApi from "../../api/construction";
import { errorMessage, useLoad } from "../kit";
import { AppImage, Text } from "../ui";
import { PhotoPicker } from "./files";
import { openUrl } from "./follow";
import { ErrorNote, PanelEmpty, SmallInput } from "./panelParts";
import { Bones, ConPage, dateTime, plural, S } from "./ui";

/** Renders the whole page, because the message box stays above the keyboard at its foot. */
export default function MessageThread({ projectId, peerName, page }) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [photos, setPhotos] = useState([]);
  const [attach, setAttach] = useState(false);
  const [sending, setSending] = useState(false);
  const { data, loading, refreshing, refresh, reload, error: loadError } = useLoad(
    async () => {
      const result = await constructionApi.listMessages(projectId, { limit: 100 });
      // Opening the thread is reading it.
      constructionApi.markMessagesRead(projectId).catch(() => {});
      return result?.messages || [];
    },
    [projectId],
    { silent: true },
  );
  const messages = data || [];
  const canSend = !sending && Boolean(draft.trim() || photos.length);

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError("");
    try {
      await constructionApi.sendMessage(projectId, { body: draft.trim(), attachments: photos.map((url) => ({ url, kind: "image" })) });
      setDraft("");
      setPhotos([]);
      setAttach(false);
      await reload();
    } catch (err) {
      setError(errorMessage(err, "Could not send that"));
    } finally {
      setSending(false);
    }
  };
  const retract = async (id) => {
    try {
      await constructionApi.retractMessage(projectId, id);
      await reload();
    } catch (err) {
      setError(errorMessage(err, "Could not retract it"));
    }
  };

  const on = attach || photos.length > 0;
  return (
    <ConPage
      {...page}
      scrollRef={scrollRef}
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      refreshing={refreshing}
      onRefresh={refresh}
      contentStyle={{ paddingBottom: 12, gap: 10 }}
      footer={
        <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
          <ErrorNote style={{ marginBottom: 8 }}>{error || (loadError ? errorMessage(loadError, "Could not load the conversation") : "")}</ErrorNote>
          {attach ? (
            <View style={styles.attach}>
              <View style={{ marginBottom: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: S[700] }}>Attach photos</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Cancel attachments" hitSlop={10} onPress={() => { setAttach(false); setPhotos([]); }}>
                  <X size={14} color={S[400]} />
                </Pressable>
              </View>
              <PhotoPicker values={photos} onChange={setPhotos} max={10} folder="construction/messages" label="Add photos" />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
            <Pressable key={String(on)} accessibilityRole="button" accessibilityLabel="Attach" onPress={() => setAttach((v) => !v)} style={[styles.square, { backgroundColor: on ? "rgba(254,154,0,0.15)" : S[100] }]}>
              <Paperclip size={16} color={on ? "#bb4d00" : S[500]} />
            </Pressable>
            <SmallInput multiline value={draft} onChangeText={setDraft} placeholder={peerName ? `Message ${peerName}…` : "Write a message…"} accessibilityLabel="Message" style={{ flex: 1, minHeight: 36, maxHeight: 112, borderRadius: 14 }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!canSend} onPress={send} style={[styles.square, { backgroundColor: S[900] }, !canSend && { opacity: 0.4 }]}>
              {sending ? <ActivityIndicator size="small" color="#fff" /> : <Send size={16} color="#fff" />}
            </Pressable>
          </View>
          {photos.length ? <Text style={{ marginTop: 4, fontSize: 10.5, lineHeight: 15.75, color: S[500] }}>{plural(photos.length, "photo")} will be attached</Text> : null}
        </View>
      }
    >
      {loading ? (
        <Bones height={48} gap={10} />
      ) : messages.length ? (
        messages.map((m) => <Bubble key={m._id} message={m} onRetract={() => retract(m._id)} />)
      ) : (
        <PanelEmpty title="No messages yet" detail="Anything agreed here stays with the project permanently — much safer than a personal chat that gets lost." />
      )}
    </ConPage>
  );
}

const link = { fontSize: 10, lineHeight: 15, fontWeight: "700", color: S[400] };

function Bubble({ message: m, onRetract }) {
  const [confirming, setConfirming] = useState(false);
  if (m.senderType === "SYSTEM")
    return (
      <View style={styles.system}>
        <Info size={12} color={S[400]} style={{ marginTop: 3 }} />
        <Text style={{ flexShrink: 1, fontSize: 10.5, lineHeight: 17, color: S[600] }}>
          {m.body}
          <Text style={{ fontSize: 10.5, color: S[400] }}>  {dateTime(m.createdAt)}</Text>
        </Text>
      </View>
    );

  const mine = m.senderType === "CUSTOMER";
  const support = m.senderType === "ADMIN";
  const look = m.isRetracted
    ? [{ backgroundColor: S[100] }, S[400]]
    : support
      ? [{ backgroundColor: "#f5f3ff", borderWidth: 1, borderColor: "#ddd6ff" }, "#4d179a"]
      : mine
        ? [{ backgroundColor: S[900] }, "#fff"]
        : [{ backgroundColor: "#fff", borderWidth: 1, borderColor: S[200] }, S[900]];
  const files = m.attachments || [];
  return (
    <View style={{ maxWidth: "82%", alignSelf: mine ? "flex-end" : "flex-start", alignItems: mine ? "flex-end" : "flex-start" }}>
      {mine ? null : <Text style={{ marginBottom: 2, paddingHorizontal: 4, fontSize: 10, lineHeight: 15, fontWeight: "700", color: S[500] }}>{support ? "SMS Pro Support" : m.senderName}</Text>}
      <View key={String(m.isRetracted)} style={[styles.bubble, look[0]]}>
        {m.isRetracted ? (
          <Text style={{ fontSize: 11, lineHeight: 16.5, color: look[1] }}>This message was retracted</Text>
        ) : (
          <>
            {m.body ? <Text selectable style={{ fontSize: 11.5, lineHeight: 18.7, color: look[1] }}>{m.body}</Text> : null}
            {files.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, width: files.length > 1 ? 206 : 100, marginTop: m.body ? 8 : 0 }}>
                {files.map((a, i) => (
                  <Pressable key={`${a.url}-${i}`} accessibilityRole="imagebutton" accessibilityLabel={a.fileName || `Attachment ${i + 1}`} onPress={() => openUrl(a.url)}>
                    <AppImage placeholderType="none" src={a.url} width={240} contentFit="cover" style={{ width: 100, height: 100, borderRadius: 10, backgroundColor: S[200] }} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        )}
      </View>
      <View style={{ marginTop: 2, paddingHorizontal: 4, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ fontSize: 10, lineHeight: 15, color: S[400] }}>{dateTime(m.createdAt)}</Text>
        {mine && !m.isRetracted ? (
          <>
            <Text accessibilityRole="button" onPress={() => { if (confirming) onRetract(); setConfirming(!confirming); }} style={[link, confirming && { color: "#ec003f" }]}>Retract</Text>
            {confirming ? <Text accessibilityRole="button" onPress={() => setConfirming(false)} style={link}>Cancel</Text> : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { borderTopWidth: 1, borderTopColor: S[200], backgroundColor: S[50], paddingHorizontal: 16, paddingTop: 10 },
  attach: { marginBottom: 8, borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 10 },
  square: { width: 36, height: 36, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  system: { alignSelf: "center", maxWidth: "85%", marginVertical: 2, flexDirection: "row", alignItems: "flex-start", gap: 6, borderRadius: 10, backgroundColor: S[100], paddingHorizontal: 10, paddingVertical: 6 },
  bubble: { borderRadius: 24, paddingHorizontal: 12, paddingVertical: 8 },
});
