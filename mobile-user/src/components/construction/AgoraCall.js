// Web construction/shared/AgoraCall.jsx: a full-screen video call in one Agora channel.
// `join` is what the server hands out ({ appId, channel, uid, token }); the token is signed there,
// so nobody can join a call that is not theirs. Whichever side hangs up (or loses the connection)
// ends the call for the other, through `onEnd`. `rearCamera` asks for the back camera.
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Modal, PermissionsAndroid, Platform, Pressable, StyleSheet, View } from "react-native";
import createAgoraRtcEngine, {
  CameraDirection, ChannelProfileType, ClientRoleType, ConnectionStateType, RemoteVideoState, RtcSurfaceView,
} from "react-native-agora";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../ui";

/** Camera and microphone, asked for when the call starts. Either may be refused. */
async function askPermissions() {
  if (Platform.OS !== "android") return { mic: true, cam: true };
  const { CAMERA, RECORD_AUDIO } = PermissionsAndroid.PERMISSIONS;
  const result = await PermissionsAndroid.requestMultiple([CAMERA, RECORD_AUDIO]);
  const granted = PermissionsAndroid.RESULTS.GRANTED;
  return { mic: result[RECORD_AUDIO] === granted, cam: result[CAMERA] === granted };
}

export default function AgoraCall({ join, title, remoteLabel = "the other person", rearCamera = false, onEnd }) {
  const insets = useSafeAreaInsets();
  const engineRef = useRef(null);
  const endedRef = useRef(false);
  const onEndRef = useRef(onEnd);
  const [phase, setPhase] = useState("connecting"); // connecting | live | error
  const [remoteUid, setRemoteUid] = useState(null);
  const [remoteVideo, setRemoteVideo] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [hasCamera, setHasCamera] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  const finish = (reason) => {
    if (endedRef.current) return;
    endedRef.current = true;
    onEndRef.current?.(reason);
  };

  useEffect(() => {
    let cancelled = false;
    const fail = (message) => {
      if (cancelled) return;
      setError(message || "Could not start the video call");
      setPhase("error");
    };
    const handler = {
      onJoinChannelSuccess: () => !cancelled && setPhase("live"),
      onUserJoined: (_c, uid) => !cancelled && setRemoteUid(uid),
      onUserOffline: () => {
        if (cancelled || endedRef.current) return;
        endedRef.current = true;
        onEndRef.current?.("remote_left");
      },
      onRemoteVideoStateChanged: (_c, uid, state) => {
        if (cancelled) return;
        setRemoteUid(uid);
        if (state === RemoteVideoState.RemoteVideoStateStarting || state === RemoteVideoState.RemoteVideoStateDecoding) setRemoteVideo(true);
        if (state === RemoteVideoState.RemoteVideoStateStopped || state === RemoteVideoState.RemoteVideoStateFailed) setRemoteVideo(false);
      },
      onConnectionStateChanged: (_c, state) => {
        if (state === ConnectionStateType.ConnectionStateFailed) fail("The connection was lost");
      },
    };

    (async () => {
      // Camera or microphone refused? Stay in the call with whatever works.
      const allowed = await askPermissions();
      if (cancelled) return;
      if (!allowed.mic) setMicOn(false);
      if (!allowed.cam) {
        setHasCamera(false);
        setCamOn(false);
      }

      const engine = createAgoraRtcEngine();
      engineRef.current = engine;
      engine.initialize({ appId: join.appId, channelProfile: ChannelProfileType.ChannelProfileCommunication });
      engine.registerEventHandler(handler);
      engine.enableVideo();
      if (allowed.cam) {
        if (rearCamera) engine.setCameraCapturerConfiguration({ cameraDirection: CameraDirection.CameraRear });
        engine.startPreview();
      } else {
        engine.enableLocalVideo(false);
      }
      const code = engine.joinChannel(join.token, join.channel, Number(join.uid), {
        clientRoleType: ClientRoleType.ClientRoleBroadcaster,
        publishMicrophoneTrack: allowed.mic,
        publishCameraTrack: allowed.cam,
        autoSubscribeAudio: true,
        autoSubscribeVideo: true,
      });
      if (code < 0) fail(`Could not join the call (${code})`);
    })().catch((err) => fail(err?.message));

    return () => {
      cancelled = true;
      const engine = engineRef.current;
      engineRef.current = null;
      if (engine) {
        try {
          engine.unregisterEventHandler(handler);
          engine.leaveChannel();
          engine.release();
        } catch {
          // Already gone.
        }
      }
    };
    // The call is for one channel; a new join means a new component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMic = () => {
    if (!engineRef.current) return;
    engineRef.current.muteLocalAudioStream(micOn);
    setMicOn(!micOn);
  };
  const toggleCam = () => {
    if (!engineRef.current) return;
    engineRef.current.enableLocalVideo(!camOn);
    setCamOn(!camOn);
  };

  const live = phase === "live";
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => finish("hangup")}>
      <View style={[styles.page, { paddingTop: insets.top }]}>
        <View style={styles.head}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#fff" }}>{title}</Text>
          <Text style={{ fontSize: 11, lineHeight: 16, color: "#90a1b9" }}>
            {phase === "connecting" ? "Connecting…" : phase === "error" ? "Could not connect" : "Live"}
          </Text>
        </View>

        <View style={styles.stage}>
          {remoteUid != null && remoteVideo ? (
            <RtcSurfaceView canvas={{ uid: remoteUid }} style={StyleSheet.absoluteFill} />
          ) : (
            <View style={styles.waiting}>
              <Text style={{ fontSize: 14, lineHeight: 20, color: "#cad5e2", textAlign: "center" }}>
                {phase === "error" ? error : `Waiting for ${remoteLabel}'s camera…`}
              </Text>
            </View>
          )}
          {hasCamera && camOn ? (
            <View style={styles.pip}>
              <RtcSurfaceView zOrderMediaOverlay canvas={{ uid: 0 }} style={StyleSheet.absoluteFill} />
            </View>
          ) : null}
        </View>

        <View style={[styles.controls, { paddingBottom: 32 + insets.bottom }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={micOn ? "Mute microphone" : "Unmute microphone"}
            disabled={!live}
            onPress={toggleMic}
            style={[styles.round, { backgroundColor: micOn ? "rgba(255,255,255,0.15)" : "#fff" }, !live && styles.off]}
          >
            {micOn ? <Mic size={20} color="#fff" /> : <MicOff size={20} color="#0f172b" />}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="End call" onPress={() => finish("hangup")} style={styles.hangUp}>
            <PhoneOff size={24} color="#fff" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={camOn ? "Turn camera off" : "Turn camera on"}
            disabled={!live || !hasCamera}
            onPress={toggleCam}
            style={[styles.round, { backgroundColor: camOn ? "rgba(255,255,255,0.15)" : "#fff" }, (!live || !hasCamera) && styles.off]}
          >
            {camOn ? <Video size={20} color="#fff" /> : <VideoOff size={20} color="#0f172b" />}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#020618" },
  head: { paddingHorizontal: 16, paddingVertical: 12 },
  stage: { flex: 1, backgroundColor: "#0f172b" },
  waiting: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  pip: { position: "absolute", right: 12, bottom: 12, width: 96, height: 144, borderRadius: 12, overflow: "hidden", backgroundColor: "#1d293d", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 20, paddingHorizontal: 16, paddingTop: 16 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  hangUp: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "#e7000b" },
  off: { opacity: 0.4 },
});
