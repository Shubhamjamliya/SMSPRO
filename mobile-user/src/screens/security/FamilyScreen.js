// Web modules/security/pages/Family.jsx, shared by Family, School and Office. `?add=1` opens the Add sheet.
import { router, useLocalSearchParams } from "expo-router";
import { Check, ChevronRight, Eye, Hash, MapPin, Power, QrCode, Send, UserPlus } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { securityApi, timeAgo } from "../../api/security";
import { useAction, useLoad } from "../../components/kit";
import { FindByCode, useFindByCode } from "../../components/security/FindByCode";
import { GROUPS, SCHOOL_ROLES, relationLabel } from "../../components/security/groups";
import { Avatar, Consent, FoundPerson, Hint } from "../../components/security/parts";
import { AddButton, Button, Card, CheckBox, ChoiceChips, ConfirmSheet, Empty, ErrorState, Field, Input, ListSkeleton, SecPage, Sheet, StatusPill, T, Toggle, Tx } from "../../components/security/ui";
import { useSecurity } from "../../components/shell/securityStore";
import { toast } from "../../components/ui";
import useFocusReload from "../../hooks/useFocusReload";
import useLatest from "../../hooks/useLatest";
import useLocationShare from "../../hooks/useLocationShare";

const CONSENT = [
  { icon: MapPin, text: "Your live location is shared with this person while the app is open." },
  { icon: Eye, text: "You can see who can view your location, right here, at any time." },
  { icon: Power, text: "You can pause sharing or leave whenever you want." },
];

export default function FamilyScreen({ group }) {
  const ui = GROUPS[group];
  const { add } = useLocalSearchParams();
  const { familyTick } = useSecurity();
  const { data, setData, refreshing, error, reload, refresh } = useLoad(() => securityApi.listFamily(group), [group], { silent: true });
  useFocusReload(reload);
  const reloadRef = useLatest(reload);
  useEffect(() => {
    if (familyTick) reloadRef.current();
  }, [familyTick, reloadRef]);
  const [accepting, setAccepting] = useState(null);
  const [leaving, setLeaving] = useState(null); // {id, kind: cancel | decline | stop}
  const [busy, run] = useAction();

  const { members = [], requests = [], trackedBy = [] } = data || {};
  // Report my position while someone I accepted can see it.
  useLocationShare(trackedBy.some((t) => t.sharing), securityApi.sendFamilyLocation, { everyMs: 10_000 });

  const openAdd = () => router.setParams({ add: "1" });
  const leave = () =>
    run(async () => {
      if (leaving.kind === "cancel") await securityApi.removeFamilyMember(leaving.id);
      else await securityApi.leaveFamily(leaving.id);
      setLeaving(null);
      reload();
    }, { success: { cancel: "Request cancelled", decline: "Request declined", stop: "Location sharing stopped" }[leaving.kind] });
  const toggleSharing = async (link, sharing) => {
    setData((d) => ({ ...d, trackedBy: d.trackedBy.map((t) => (t.id === link.id ? { ...t, sharing } : t)) }));
    try {
      await securityApi.setFamilySharing(link.id, sharing);
    } catch (e) {
      toast.error(e.message);
      reload();
    }
  };
  const confirm = {
    cancel: { title: "Cancel this request?", text: "They won't be able to accept it any more.", confirmLabel: "Cancel request" },
    decline: { title: "Decline request?", text: "They won't see your location.", confirmLabel: "Decline" },
    stop: { title: "Stop sharing?", text: "They will no longer see your location.", confirmLabel: "Stop sharing" },
  }[leaving?.kind];

  return (
    <SecPage nav title={ui.title} subtitle={ui.subtitle} backTo="/security" right={<AddButton icon={UserPlus} onPress={openAdd} />} refreshing={refreshing} onRefresh={refresh}>
      <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 16 }}>
        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data ? (
          <ListSkeleton rows={2} />
        ) : (
          <>
            {group === "family" ? (
              <Card onPress={() => router.push("/security/tags/new?type=person")} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: "#FBEADF", borderColor: "#F3D3BC" }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" }}><QrCode size={22} color="#9A4A16" /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Tx s={14.5} w="700" c="#6B3410">Child without a phone?</Tx>
                  <Tx s={12.5} lh={1.375} c="rgba(107,52,16,0.85)">{"Link a Shuzox QR to their bag or ID card. Whoever finds them sees the parents' names and can call you."}</Tx>
                </View>
                <ChevronRight size={18} color="#9A4A16" />
              </Card>
            ) : null}
            {requests.map((r) => (
              <Card key={r.id} style={{ padding: 16, borderColor: T.gold }}>
                <Tx s={12} w="700" c={T.goldDeep} style={{ letterSpacing: 0.6, textTransform: "uppercase" }}>{ui.title} request</Tx>
                <Tx s={15} w="700" style={{ marginTop: 4 }}>{r.headName} wants to add you as {relationLabel(r.relation).toLowerCase()}</Tx>
                <Tx s={12.5} c={T.soft} style={{ marginTop: 4 }}>If you accept, they can see your live location.</Tx>
                <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                  <Button variant="outline" style={{ flex: 1 }} onPress={() => setLeaving({ id: r.id, kind: "decline" })}>Decline</Button>
                  <Button icon={Check} style={{ flex: 1 }} onPress={() => setAccepting(r)}>Accept</Button>
                </View>
              </Card>
            ))}

            {!members.length && !requests.length && !trackedBy.length ? (
              <Empty
                icon={ui.icon}
                title={`No ${group} members yet`}
                text={`Scan the ${ui.qrOwner} personal QR or enter its number. Once they accept, you can see their location.`}
                action={<Button icon={UserPlus} onPress={openAdd}>{`Add ${ui.noun}`}</Button>}
              />
            ) : null}

            {members.map((m) => (
              <Card key={m.id} onPress={m.status === "active" ? () => router.push(`/security/${group}/${m.id}`) : undefined} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
                <Avatar name={m.name} photoUrl={m.photoUrl} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Tx s={15} w="700" numberOfLines={1}>{m.name}</Tx>
                  <Tx s={12.5} c={T.soft}>{relationLabel(m.relation)}</Tx>
                  <View style={{ marginTop: 4 }}><MemberStatus member={m} /></View>
                </View>
                {m.status === "active" ? <ChevronRight size={18} color={T.soft} /> : <RedLink style={{ alignSelf: "center" }} onPress={() => setLeaving({ id: m.id, kind: "cancel" })}>Cancel</RedLink>}
              </Card>
            ))}

            {trackedBy.length ? (
              <>
                <Tx s={12} w="700" c={T.soft} style={{ paddingTop: 12, letterSpacing: 0.6, textTransform: "uppercase" }}>Who can see my location</Tx>
                {trackedBy.map((t) => (
                  <Card key={t.id} style={{ padding: 14 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Tx s={15} w="700" numberOfLines={1}>{t.headName}</Tx>
                        <Tx s={12.5} c={T.soft}>{t.sharing ? "Sharing live location" : "Sharing paused"}</Tx>
                      </View>
                      <Toggle checked={t.sharing} onChange={(on) => toggleSharing(t, on)} label={`Share location with ${t.headName}`} />
                    </View>
                    <RedLink style={{ marginTop: 8 }} onPress={() => setLeaving({ id: t.id, kind: "stop" })}>Stop sharing & leave</RedLink>
                  </Card>
                ))}
                <Tx s={11.5} lh={1.625} c={T.soft}>Your location is sent only while this app is open on your phone.</Tx>
              </>
            ) : null}
          </>
        )}
      </View>

      <AddMember group={group} ui={ui} open={add === "1"} onClose={() => router.setParams({ add: undefined })} onSent={reload} />
      <AcceptRequest key={accepting?.id || ""} group={group} request={accepting} consentVersion={data?.consentVersion} onClose={() => setAccepting(null)} onDone={reload} />
      <ConfirmSheet open={Boolean(leaving)} onClose={() => setLeaving(null)} {...confirm} tone="danger" loading={busy} onConfirm={leave} />
    </SecPage>
  );
}

const RedLink = ({ children, onPress, style }) => (
  <Pressable accessibilityRole="button" hitSlop={10} onPress={onPress} style={[{ alignSelf: "flex-start" }, style]}><Tx s={12.5} w="600" c={T.red}>{children}</Tx></Pressable>
);

function MemberStatus({ member }) {
  if (member.status === "invited") return <StatusPill tone="warn">Request sent</StatusPill>;
  if (!member.sharing) return <StatusPill>Sharing paused</StatusPill>;
  if (member.lastLocation?.at) return <StatusPill tone="live">{`Seen ${timeAgo(member.lastLocation.at)}`}</StatusPill>;
  return <StatusPill>Waiting for location</StatusPill>;
}

/** Scan or type the QR number, then name, relation and a private note. School asks Student / Teacher first. */
function AddMember({ group, ui, open, onClose, onSent }) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [note, setNote] = useState("");
  const [saving, run] = useAction();
  const finder = useFindByCode({
    search: (code) => securityApi.lookupFamilyMember(code, group),
    invalid: "The QR number has 12 letters and numbers, like 7K2M-9XPA-Q3TD.",
    onFound: (person) => setName(person.name === "QR Security user" ? "" : person.name || ""),
  });
  const { found, scanning } = finder;
  const pickingRole = group === "school" && !relation && !found;
  const reset = () => {
    finder.reset();
    setName("");
    setNote("");
  };
  const close = () => {
    onClose();
    reset();
    setRelation("");
  };
  const send = () => {
    if (name.trim().length < 2) {
      toast.error("Enter their name");
      return;
    }
    if (!relation) {
      toast.error(`Choose their ${ui.roleLabel.toLowerCase()}`);
      return;
    }
    run(async () => {
      await securityApi.requestFamilyMember({ code: found.code, group, name: name.trim(), relation, privateNote: note.trim() });
      close();
      onSent();
    }, { success: `Request sent to ${name.trim()}. They'll be added once they accept.` });
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={found ? `Add ${ui.noun}` : pickingRole ? "Who are you adding?" : `Scan ${ui.qrOwner} QR`}
      footer={pickingRole ? null : found ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button variant="outline" style={{ flex: 1 }} onPress={reset}>Back</Button>
          <Button icon={Send} style={{ flex: 1 }} loading={saving} disabled={Boolean(found.linkStatus)} onPress={send}>Send request</Button>
        </View>
      ) : scanning ? (
        <Button variant="outline" onPress={() => finder.setScanning(false)}>Enter QR number instead</Button>
      ) : (
        <Button icon={Hash} loading={finder.checking} onPress={() => finder.lookup(finder.code)}>Find</Button>
      )}
    >
      {found ? (
        <View style={{ gap: 16 }}>
          <FoundPerson found={found} />
          {found.linkStatus ? (
            <Hint warn>{found.linkStatus === "invited" ? "You've already sent this person a request. Waiting for them to accept." : "This person is already added."}</Hint>
          ) : (
            <>
              <Field label="Name" hint="How you want to see them in your list"><Input value={name} onChangeText={setName} placeholder="e.g. Aarav" accessibilityLabel="Name" maxLength={60} /></Field>
              {group === "school" ? <Tx s={13} w="600">Adding as {relationLabel(relation)}</Tx> : <Field label={ui.roleLabel}><ChoiceChips value={relation} onChange={setRelation} options={ui.roles} /></Field>}
              <Field label="Private note" optional hint="Only you can see this"><Input multiline value={note} onChangeText={setNote} placeholder="e.g. Goes to school by bus" accessibilityLabel="Private note" maxLength={300} /></Field>
              <Hint>{"They'll get a request in their app. You can see their location only after they accept."}</Hint>
            </>
          )}
        </View>
      ) : pickingRole ? (
        <View style={{ gap: 12 }}>
          {SCHOOL_ROLES.map((r) => (
            <Card key={r.value} onPress={() => setRelation(r.value)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#E6EEF7" }}><r.icon size={22} color="#1F4E85" /></View>
              <View style={{ flex: 1 }}>
                <Tx s={15} w="700">{r.label}</Tx>
                <Tx s={12.5} c={T.soft}>{r.text}</Tx>
              </View>
              <ChevronRight size={18} color={T.soft} />
            </Card>
          ))}
        </View>
      ) : (
        <FindByCode finder={finder} scanLabel="Scan QR" scanVariant="primary" divider="or enter the QR number" label="QR number" />
      )}
    </Sheet>
  );
}

function AcceptRequest({ group, request, consentVersion, onClose, onDone }) {
  const [agreed, setAgreed] = useState(false);
  const [busy, run] = useAction();
  const accept = () =>
    run(async () => {
      await securityApi.acceptFamilyRequest(request.id, consentVersion);
      onClose();
      onDone();
    }, { success: `You're now connected with ${request.headName}` });
  return (
    <Sheet open={Boolean(request)} onClose={onClose} title={`Join ${group}`} footer={<Button icon={Check} disabled={!agreed} loading={busy} onPress={accept}>Accept & share location</Button>}>
      {request ? (
        <View>
          <Tx s={15} w="700">{request.headName} added you as {relationLabel(request.relation).toLowerCase()}</Tx>
          <Consent points={CONSENT} style={{ marginTop: 16 }} />
          <CheckBox checked={agreed} icon={Check} onPress={() => setAgreed((a) => !a)} style={{ marginTop: 16 }}><Tx s={13} lh={1.375}>I agree to share my location with {request.headName}.</Tx></CheckBox>
        </View>
      ) : null}
    </Sheet>
  );
}
