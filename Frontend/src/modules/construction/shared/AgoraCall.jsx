import { useEffect, useRef, useState } from "react";
import CallScreen from "./CallScreen";
import { Mic, MicOff, PhoneOff, SwitchCamera, Video, VideoOff } from "lucide-react";

/** "environment" (back), "user" (front) or "" when the device does not say, as on most computers. */
const facingOf = (cam) => {
  const track = cam.getMediaStreamTrack();
  const said = track.getSettings?.().facingMode;
  if (said === "environment" || said === "user") return said;
  if (/back|rear|environment/i.test(track.label)) return "environment";
  return /front|user|face/i.test(track.label) ? "user" : "";
};

/**
 * Point the camera the other way without leaving the call; the other side simply sees the new picture.
 * Phones differ in what they accept, so it asks by direction first and then by camera. The SDK turns
 * the old camera back on when the new one refuses. Returns false when nothing else could be opened.
 */
const turnCamera = async (AgoraRTC, cam, want) => {
  const before = cam.getMediaStreamTrack().getSettings?.().deviceId;
  const changed = () => (facingOf(cam) ? facingOf(cam) === want : cam.getMediaStreamTrack().getSettings?.().deviceId !== before);
  try {
    await cam.setDevice({ facingMode: want });
    if (changed()) return true;
  } catch {
    /* not every phone or browser can be asked by direction */
  }
  const now = cam.getMediaStreamTrack().getSettings?.().deviceId;
  const others = (await AgoraRTC.getCameras().catch(() => [])).filter((c) => c.deviceId && c.deviceId !== now);
  const looksRight = want === "environment" ? /back|rear|environment/i : /front|user|face/i;
  others.sort((a, b) => Number(looksRight.test(b.label)) - Number(looksRight.test(a.label)));
  for (const camera of others) {
    try {
      await cam.setDevice(camera.deviceId);
      if (changed()) return true;
    } catch {
      /* try the next one */
    }
  }
  return false;
};

/**
 * A full-screen video call in one Agora channel.
 *
 * `join` is what the server hands out ({ appId, channel, uid, token }) — the token is signed
 * there, so nobody can join a call that is not theirs. The Agora SDK is large, so it is only
 * loaded when a call actually starts. Whichever side hangs up (or loses the connection) ends
 * the call for the other, through `onEnd`.
 *
 * `rearCamera` asks for the back camera: the contractor is showing the customer the site.
 * Either side can switch cameras during the call. `endsAt` is when the server's time limit ends it.
 */
export default function AgoraCall({ join, title, remoteLabel = "the other person", rearCamera = false, endsAt = null, onEnd }) {
  const remoteRef = useRef(null);
  const localRef = useRef(null);
  const handles = useRef({ client: null, mic: null, cam: null });
  const endedRef = useRef(false);
  const [phase, setPhase] = useState("connecting"); // connecting | live | error
  const [remoteVideo, setRemoteVideo] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [hasCamera, setHasCamera] = useState(true);
  const [error, setError] = useState("");
  const [facing, setFacing] = useState("");
  const [turning, setTurning] = useState(false);
  const [notice, setNotice] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(null);

  const finish = (reason) => {
    if (endedRef.current) return;
    endedRef.current = true;
    onEnd?.(reason);
  };

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  // The server stops the call at the limit anyway; this warns first and then closes it cleanly.
  useEffect(() => {
    if (!endsAt) return undefined;
    const tick = () => {
      const left = Math.ceil((new Date(endsAt) - Date.now()) / 1000);
      setSecondsLeft(left);
      if (left <= 0) finish("time");
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

  /** Our own picture. The front camera is mirrored, as people expect; the back one must read the right way round. */
  const showOwn = () => {
    const { cam } = handles.current;
    const now = facingOf(cam);
    setFacing(now);
    cam.play(localRef.current, { mirror: now !== "environment" });
  };

  useEffect(() => {
    let cancelled = false;
    const h = handles.current;

    (async () => {
      try {
        const { default: AgoraRTC } = await import("agora-rtc-sdk-ng");
        if (cancelled) return;
        h.sdk = AgoraRTC;
        AgoraRTC.setLogLevel(3);

        const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
        h.client = client;

        client.on("user-published", async (user, mediaType) => {
          try {
            await client.subscribe(user, mediaType);
            if (mediaType === "video") {
              setRemoteVideo(true);
              user.videoTrack?.play(remoteRef.current);
            } else {
              user.audioTrack?.play();
            }
          } catch {
            /* a failed subscribe is retried when the other side republishes */
          }
        });
        client.on("user-unpublished", (_user, mediaType) => {
          if (mediaType === "video") setRemoteVideo(false);
        });
        client.on("user-left", () => finish("remote_left"));

        await client.join(join.appId, join.channel, join.token, join.uid);
        if (cancelled) return;

        // Camera or microphone refused? Stay in the call with whatever works.
        try {
          h.mic = await AgoraRTC.createMicrophoneAudioTrack();
        } catch {
          h.mic = null;
          setMicOn(false);
        }
        try {
          h.cam = await AgoraRTC.createCameraVideoTrack(
            rearCamera ? { encoderConfig: "480p_2", facingMode: "environment" } : { encoderConfig: "480p_2" },
          );
        } catch {
          h.cam = null;
          setHasCamera(false);
          setCamOn(false);
        }
        // Asked for the back camera and given the front one, as some phones do: ask again, more firmly.
        if (h.cam && rearCamera && facingOf(h.cam) === "user" && !cancelled) await turnCamera(AgoraRTC, h.cam, "environment");
        if (cancelled) {
          h.mic?.close();
          h.cam?.close();
          return;
        }
        const tracks = [h.mic, h.cam].filter(Boolean);
        if (tracks.length) await client.publish(tracks);
        if (cancelled) return;
        if (h.cam) showOwn();
        setPhase("live");
      } catch (err) {
        if (cancelled) return;
        setError(err?.message || "Could not start the video call");
        setPhase("error");
      }
    })();

    return () => {
      cancelled = true;
      h.mic?.close();
      h.cam?.close();
      h.client?.removeAllListeners?.();
      h.client?.leave?.().catch(() => {});
      h.client = null;
      h.mic = null;
      h.cam = null;
    };
    // The call is for one channel; a new join means a new component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMic = async () => {
    if (!handles.current.mic) return;
    await handles.current.mic.setEnabled(!micOn);
    setMicOn(!micOn);
  };
  const toggleCam = async () => {
    if (!handles.current.cam) return;
    await handles.current.cam.setEnabled(!camOn);
    setCamOn(!camOn);
  };

  const switchCamera = async () => {
    const { cam, sdk } = handles.current;
    if (!cam || turning) return;
    setTurning(true);
    try {
      const turned = await turnCamera(sdk, cam, facing === "environment" ? "user" : "environment");
      // Hung up while the camera was opening.
      if (!handles.current.cam) return;
      showOwn();
      if (!turned) setNotice("This device did not allow another camera.");
    } catch {
      setNotice("The camera could not be switched. Turn it off and on, then try again.");
    } finally {
      setTurning(false);
    }
  };

  return (
    <CallScreen className="bg-slate-950">
      <div className="flex items-center justify-between px-4 py-3">
        <div>
          <p className="text-sm font-bold">{title}</p>
          <p className="text-[11px] text-slate-400">
            {phase === "connecting" ? "Connecting…" : phase === "error" ? "Could not connect" : "Live"}
          </p>
        </div>
        {secondsLeft != null && secondsLeft <= 120 ? (
          <p className="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950">
            Ends in {Math.max(0, Math.floor(secondsLeft / 60))}:{String(Math.max(0, secondsLeft) % 60).padStart(2, "0")}
          </p>
        ) : null}
      </div>

      <div className="relative min-h-0 flex-1">
        <div ref={remoteRef} className="h-full w-full bg-slate-900" />
        {!remoteVideo ? (
          <div className="absolute inset-0 flex items-center justify-center px-8 text-center text-sm text-slate-300">
            {phase === "error" ? error : `Waiting for ${remoteLabel}'s camera…`}
          </div>
        ) : null}
        <div
          ref={localRef}
          className={`absolute bottom-3 right-3 h-36 w-24 overflow-hidden rounded-xl bg-slate-800 shadow-lg ring-1 ring-white/20 ${hasCamera ? "" : "hidden"}`}
        />
        {notice ? (
          <p role="status" className="absolute inset-x-4 top-3 rounded-lg bg-black/70 px-4 py-2.5 text-center text-sm">{notice}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-center gap-5 px-4 pb-8 pt-4">
        <button
          type="button"
          onClick={toggleMic}
          disabled={phase !== "live"}
          aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
          className={`flex h-12 w-12 items-center justify-center rounded-full ${micOn ? "bg-white/15" : "bg-white text-slate-900"} disabled:opacity-40`}
        >
          {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={() => finish("hangup")}
          aria-label="End call"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 hover:bg-red-700"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={toggleCam}
          disabled={phase !== "live" || !hasCamera}
          aria-label={camOn ? "Turn camera off" : "Turn camera on"}
          className={`flex h-12 w-12 items-center justify-center rounded-full ${camOn ? "bg-white/15" : "bg-white text-slate-900"} disabled:opacity-40`}
        >
          {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={switchCamera}
          disabled={phase !== "live" || !hasCamera || !camOn || turning}
          aria-label="Switch camera"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 disabled:opacity-40"
        >
          <SwitchCamera className={`h-5 w-5 ${turning ? "animate-pulse" : ""}`} />
        </button>
      </div>
    </CallScreen>
  );
}
