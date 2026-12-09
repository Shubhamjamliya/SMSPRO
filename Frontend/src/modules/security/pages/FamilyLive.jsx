import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Clock, Locate, MapPin, Trash2, WifiOff } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useWatchFamilyMember } from "../services/socket";
import { DriverAvatar } from "../components/DriverBits";
import { GROUP_UI, relationLabel } from "./Family";
import { Button, Card, ConfirmSheet, ErrorState, SecurityShell, Skeleton, StatusPill, T, TopBar, timeAgo } from "../components/ui";

const LiveMap = lazy(() => import("../components/LiveMap"));

const STALE_MS = 3 * 60 * 1000;

export default function FamilyLive({ group = "family" }) {
  const { linkId } = useParams();
  const navigate = useNavigate();
  const [member, setMember] = useState(null);
  const [position, setPosition] = useState(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recenterKey, setRecenterKey] = useState(0);
  const [, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setError("");
      const m = await securityApi.familyMember(linkId);
      setMember(m);
      setPosition(m.lastLocation || null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [linkId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);

  useWatchFamilyMember(
    linkId,
    (p) => setPosition(p),
    (p) => (p.ended ? navigate(`/security/${group}`, { replace: true }) : load()),
  );

  const remove = async () => {
    setBusy(true);
    try {
      await securityApi.removeFamilyMember(linkId);
      toast.success("Removed — location sharing stopped");
      navigate(`/security/${group}`, { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  const lastAt = position?.at ? new Date(position.at).getTime() : 0;
  const stale = !lastAt || Date.now() - lastAt > STALE_MS;

  return (
    <SecurityShell>
      <TopBar title={member?.name || GROUP_UI[group].title} subtitle={member ? relationLabel(member.relation) : ""} backTo={`/security/${group}`} />
      <div className="space-y-3 px-4 pt-4 pb-8">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !member ? (
          <Skeleton className="h-[320px] w-full rounded-[22px]" />
        ) : (
          <>
            {!member.sharing ? (
              <Card className="flex items-center gap-3 p-4">
                <WifiOff size={18} style={{ color: T.inkSoft }} />
                <p className="text-[13px]">{member.name} has paused location sharing.</p>
              </Card>
            ) : (
              <Suspense fallback={<Skeleton className="h-[320px] w-full rounded-[22px]" />}>
                <div className="relative">
                  <LiveMap trail={[]} position={position} heading={position?.heading} height={340} recenterKey={recenterKey} />
                  {position ? (
                    <button
                      type="button"
                      onClick={() => setRecenterKey((k) => k + 1)}
                      className="absolute right-3 top-3 z-[500] flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-md"
                      aria-label="Centre on location"
                    >
                      <Locate size={18} />
                    </button>
                  ) : null}
                </div>
              </Suspense>
            )}

            <Card className="flex items-center gap-3 p-4">
              <DriverAvatar driver={{ driverName: member.name, photoUrl: member.photoUrl }} size={50} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold">{member.name}</p>
                <div className="mt-1">
                  {!member.sharing ? (
                    <StatusPill tone="neutral">Sharing paused</StatusPill>
                  ) : !position ? (
                    <StatusPill tone="neutral">Waiting for location</StatusPill>
                  ) : stale ? (
                    <StatusPill tone="warn">Last seen {timeAgo(position.at)}</StatusPill>
                  ) : (
                    <StatusPill tone="live">Live · {timeAgo(position.at)}</StatusPill>
                  )}
                </div>
              </div>
              {position ? (
                <a
                  href={`https://www.google.com/maps?q=${position.lat},${position.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-white"
                  style={{ backgroundColor: T.ink }}
                >
                  <MapPin size={15} /> Open map
                </a>
              ) : null}
            </Card>

            {stale && member.sharing && position ? (
              <p className="flex items-start gap-2 text-[12px] leading-snug" style={{ color: T.inkSoft }}>
                <Clock size={13} className="mt-0.5 shrink-0" />
                Location updates only while {member.name} has the app open. This is their last known position.
              </p>
            ) : null}

            {member.privateNote ? (
              <Card className="p-4">
                <p className="text-[12px] font-bold uppercase tracking-wider" style={{ color: T.inkSoft }}>Your private note</p>
                <p className="mt-1 text-[13.5px] leading-snug">{member.privateNote}</p>
              </Card>
            ) : null}

            <Button variant="ghost" className="w-full text-red-700" icon={Trash2} onClick={() => setRemoving(true)}>
              Remove
            </Button>
          </>
        )}
      </div>

      <ConfirmSheet
        open={removing}
        onClose={() => setRemoving(false)}
        title="Remove this person?"
        text="You will no longer see their location."
        confirmLabel="Remove"
        tone="danger"
        loading={busy}
        onConfirm={remove}
      />
    </SecurityShell>
  );
}
