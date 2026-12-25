import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";

/**
 * A full-screen video call in one Agora channel.
 *
 * `join` is what the server hands out ({ appId, channel, uid, token }) — the token is signed
 * there, so nobody can join a call that is not theirs. The Agora SDK is large, so it is only
 * loaded when a call actually starts. Whichever side hangs up (or loses the connection) ends
 * the call for the other, through `onEnd`.
 *
 * `rearCamera` asks for the back camera: the contractor is showing the customer the site.
 */
export default function AgoraCall({ join, title, remoteLabel = "the other person", rearCamera = false, onEnd }) {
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

  const finish = (reason) => {
    if (endedRef.current) return;
    endedRef.current = true;
    onEnd?.(reason);
  };

  useEffect(() => {
    let cancelled = false;
    const h = handles.current;

    (async () => {
      try {
        const { default: AgoraRTC } = await import("agora-rtc-sdk-ng");
        if (cancelled) return;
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
        if (cancelled) {
          h.mic?.close();
          h.cam?.close();
          return;
        }
        const tracks = [h.mic, h.cam].filter(Boolean);
        if (tracks.length) await client.publish(tracks);
        h.cam?.play(localRef.current);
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

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-slate-950 text-white">
      <div className="flex items-center justify-between px-4 py-3">
        <div>
          <p className="text-sm font-bold">{title}</p>
          <p className="text-[11px] text-slate-400">
            {phase === "connecting" ? "Connecting…" : phase === "error" ? "Could not connect" : "Live"}
          </p>
        </div>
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
      </div>
    </div>
  );
}
