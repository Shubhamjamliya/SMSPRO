// The project's papers (web construction/shared/DocumentVault.jsx): what is missing matters as much
// as what is filed, and an old version is kept but never shown as the current one.
import { AlertTriangle, FileText, History, Plus, Shield } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import constructionApi from "../../api/construction";
import { errorMessage, useLoad } from "../kit";
import { Skeleton, Text } from "../ui";
import { DocumentPicker } from "./files";
import { openUrl } from "./follow";
import { ErrorNote, FieldLabel, PanelEmpty, PanelHead, PanelSheet, SheetActions, SmallButton, SmallInput } from "./panelParts";
import { Bones, dateTime, plural, S, Select, shortDate } from "./ui";

const tiny = { fontSize: 10.5, lineHeight: 15.75, color: S[500] };

export default function DocumentVault({ projectId }) {
  const { data, loading, error: loadError, reload } = useLoad(() => constructionApi.listProjectDocuments(projectId), [projectId], { silent: true });
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(null); // {supersedes?}
  const [historyFor, setHistoryFor] = useState(null);
  if (loading) return <Bones height={64} gap={8} />;

  const groups = data?.groups || [];
  const missing = data?.missingTypes || [];
  return (
    <View style={{ gap: 16 }}>
      <PanelHead
        title="Project documents"
        detail="Kept permanently — you will want these years from now."
        action={<SmallButton title="Add" icon={Plus} color={S[900]} radius={14} onPress={() => setAdding({})} style={{ paddingHorizontal: 12 }} />}
      />
      <ErrorNote>{error || (loadError ? errorMessage(loadError, "Could not load the documents") : "")}</ErrorNote>

      {missing.length ? (
        <View style={styles.missing}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <AlertTriangle size={14} color="#7b3306" />
            <Text style={{ flex: 1, fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#7b3306" }}>{plural(missing.length, "document type")} not filed yet</Text>
          </View>
          <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {missing.map((type) => (
              <View key={type} style={styles.missingChip}>
                <Text style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "600", color: "#973c00" }}>{type}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {groups.length ? (
        groups.map((group) => (
          <View key={group.documentType} style={{ gap: 6 }}>
            <Text heading style={{ fontSize: 11, lineHeight: 16.5, fontWeight: "900", letterSpacing: 0.55, textTransform: "uppercase", color: S[500] }}>{group.documentType}</Text>
            {group.items.map((doc) => (
              <DocumentRow
                key={doc._id}
                doc={doc}
                onSupersede={() => setAdding({ supersedes: doc })}
                onHistory={() => setHistoryFor(doc)}
                onRevoke={async (reason) => {
                  try {
                    await constructionApi.revokeProjectDocument(projectId, doc._id, reason);
                    setError("");
                    await reload();
                  } catch (err) {
                    setError(errorMessage(err, "Could not withdraw it"));
                  }
                }}
              />
            ))}
          </View>
        ))
      ) : (
        <PanelEmpty icon={FileText} title="No documents yet" detail="Drawings, agreements, approvals, bills and warranty papers belong here." />
      )}

      {adding ? (
        <AddDocument
          types={data?.availableTypes || []}
          supersedes={adding.supersedes}
          onClose={() => setAdding(null)}
          onSubmit={async (body) => {
            await constructionApi.addProjectDocument(projectId, body);
            setAdding(null);
            await reload();
          }}
        />
      ) : null}
      {historyFor ? <VersionHistory projectId={projectId} doc={historyFor} onClose={() => setHistoryFor(null)} /> : null}
    </View>
  );
}

const Action = ({ title, color = S[600], icon: Icon, onPress }) => (
  <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4 }}>
    {Icon ? <Icon size={12} color={color} /> : null}
    <Text style={{ fontSize: 10.5, lineHeight: 15.75, fontWeight: "700", color }}>{title}</Text>
  </Pressable>
);

function DocumentRow({ doc, onSupersede, onHistory, onRevoke }) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <View style={[styles.row, doc.isRevoked && { backgroundColor: S[50] }]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={styles.icon}>
          <FileText size={16} color={S[500]} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="link" numberOfLines={1} onPress={() => openUrl(doc.fileUrl)} style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: doc.isRevoked ? S[400] : S[900], textDecorationLine: doc.isRevoked ? "line-through" : "none" }}>
            {doc.title}
          </Text>
          <View style={{ marginTop: 2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 }}>
            <Text style={tiny}>{shortDate(doc.createdAt)}</Text>
            <Text style={tiny}>· by {String(doc.uploadedByType || "").toLowerCase()}</Text>
            {doc.version > 1 ? <Text style={tiny}>· version {doc.version}</Text> : null}
            {doc.visibleToCustomer === false ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                <Shield size={12} color="#7008e7" />
                <Text style={[tiny, { fontWeight: "600", color: "#7008e7" }]}>internal</Text>
              </View>
            ) : null}
          </View>
          {doc.isRevoked ? (
            <View style={{ marginTop: 4, borderRadius: 10, backgroundColor: "#fff1f2", paddingHorizontal: 8, paddingVertical: 4 }}>
              <Text style={[tiny, { color: "#c70036" }]}>Withdrawn: {doc.revokedReason}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {doc.isRevoked ? null : (
        <View style={styles.actions}>
          {doc.version > 1 ? <Action icon={History} title={`${doc.version} versions`} onPress={onHistory} /> : null}
          <Action title="Upload new version" onPress={onSupersede} />
          <Action title="Withdraw" color="#ec003f" onPress={() => setConfirming((v) => !v)} />
        </View>
      )}
      {confirming ? (
        <View style={{ marginTop: 8, borderRadius: 10, backgroundColor: S[50], padding: 10 }}>
          <Text style={[tiny, { lineHeight: 17, color: S[600] }]}>The document stays in the record, marked as withdrawn. It is never deleted.</Text>
          <SmallInput size={11} value={reason} onChangeText={setReason} placeholder="Why is it being withdrawn?" accessibilityLabel="Why is it being withdrawn?" style={{ marginTop: 8, paddingHorizontal: 10, paddingVertical: 6 }} />
          <View style={{ marginTop: 8, flexDirection: "row", gap: 6 }}>
            <SmallButton size={10.5} title="Cancel" fg={S[700]} line={S[300]} disabled={busy} onPress={() => setConfirming(false)} />
            <SmallButton
              size={10.5}
              title="Withdraw it"
              color="#ec003f"
              busy={busy}
              disabled={reason.trim().length < 5}
              onPress={async () => {
                setBusy(true);
                await onRevoke(reason.trim());
                setBusy(false);
                setConfirming(false);
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function AddDocument({ types, supersedes, onClose, onSubmit }) {
  const [documentType, setDocumentType] = useState(supersedes?.documentType || types[0] || "");
  const [title, setTitle] = useState(supersedes ? `${supersedes.title} (revised)` : "");
  const [fileUrl, setFileUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = supersedes?.version || 1;
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await onSubmit({ documentType, title: title.trim(), fileUrl, supersedesId: supersedes?._id });
    } catch (err) {
      setError(errorMessage(err, "Could not save it"));
      setBusy(false);
    }
  };
  return (
    <PanelSheet title={supersedes ? "Upload a new version" : "Add a document"} onClose={onClose}>
      {supersedes ? (
        <View style={{ marginBottom: 12, borderRadius: 10, backgroundColor: "#fffbeb", paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ fontSize: 11, lineHeight: 17.9, color: "#973c00" }}>This will become version {version + 1}. Version {version} is kept and marked superseded — it is never deleted.</Text>
        </View>
      ) : null}
      <FieldLabel>What kind of document</FieldLabel>
      {supersedes ? (
        <SmallInput value={documentType} editable={false} accessibilityLabel="What kind of document" style={{ backgroundColor: S[50] }} />
      ) : (
        <Select value={documentType} onChange={setDocumentType} options={types.map((t) => ({ value: t, label: t }))} />
      )}
      <FieldLabel style={{ marginTop: 12 }}>Name it</FieldLabel>
      <SmallInput value={title} onChangeText={setTitle} placeholder="e.g. Approved structural drawing, rev B" accessibilityLabel="Name it" />
      <FieldLabel style={{ marginTop: 12 }}>The file</FieldLabel>
      <DocumentPicker value={fileUrl} onChange={setFileUrl} folder="construction/project-documents" label="Upload document" />
      <ErrorNote style={{ marginTop: 8 }}>{error}</ErrorNote>
      <SheetActions onClose={onClose} title={supersedes ? "File new version" : "Add document"} color={S[900]} busy={busy} disabled={!documentType || !title.trim() || !fileUrl} onPress={save} />
    </PanelSheet>
  );
}

function VersionHistory({ projectId, doc, onClose }) {
  const { data, loading } = useLoad(() => constructionApi.projectDocumentHistory(projectId, doc._id), [projectId, doc._id], { silent: true });
  return (
    <PanelSheet title={doc.title} onClose={onClose}>
      <Text style={{ marginBottom: 12, fontSize: 11, lineHeight: 16.5, color: S[500] }}>Every version is kept. The current one is at the top.</Text>
      {loading ? (
        <Skeleton style={{ height: 80, borderRadius: 10, backgroundColor: S[200] }} />
      ) : (
        <View style={{ gap: 8 }}>
          {(data || []).map((v) => (
            <View key={v._id} style={[styles.version, v.isLatest && { borderColor: "#a4f4cf", backgroundColor: "#ecfdf5" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text accessibilityRole="link" numberOfLines={1} onPress={() => openUrl(v.fileUrl)} style={{ flex: 1, fontSize: 11, lineHeight: 16.5, fontWeight: "700", color: S[900] }}>Version {v.version} — {v.title}</Text>
                <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: v.isLatest ? "#009966" : S[300] }}>
                  <Text style={{ fontSize: 10, lineHeight: 15, fontWeight: "700", color: v.isLatest ? "#fff" : S[700] }}>{v.isLatest ? "Current" : "Superseded"}</Text>
                </View>
              </View>
              <Text style={[tiny, { marginTop: 2 }]}>Filed {dateTime(v.createdAt)}{v.supersededAt ? ` · replaced ${shortDate(v.supersededAt)}` : ""}</Text>
            </View>
          ))}
        </View>
      )}
    </PanelSheet>
  );
}

const styles = StyleSheet.create({
  missing: { borderRadius: 14, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fffbeb", padding: 14 },
  missingChip: { borderRadius: 10, borderWidth: 1, borderColor: "#fee685", backgroundColor: "#fff", paddingHorizontal: 8, paddingVertical: 4 },
  row: { borderRadius: 14, borderWidth: 1, borderColor: S[200], backgroundColor: "#fff", padding: 12 },
  icon: { marginTop: 2, width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: S[100] },
  actions: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: S[100], flexDirection: "row", flexWrap: "wrap", gap: 6 },
  version: { borderRadius: 10, borderWidth: 1, borderColor: S[200], backgroundColor: S[50], padding: 10 },
});
