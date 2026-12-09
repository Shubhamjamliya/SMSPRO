import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BellOff, ChevronRight, HardHat, Trash2, X } from "lucide-react";
import useNotificationInbox from "@food/hooks/useNotificationInbox";
import { useFlavor } from "../flavor";
import { ConstructionPageHeader, ConstructionPageShell, EmptyState } from "../components/ui";

const safeTarget = (link) => {
  const value = String(link || "").trim();
  if (!value) return null;
  if (value.startsWith("/")) {
    return value.startsWith("//") || /[\\\s]/.test(value) ? null : { kind: "internal", value };
  }
  return /^https?:\/\//i.test(value) ? { kind: "external", value } : null;
};

const formatRelativeTime = (value) => {
  if (!value) return "";
  const ms = new Date(value).getTime();
  if (Number.isNaN(ms)) return "";
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

/**
 * Customer notification inbox for Construction & AMC.
 * Reads real inbox rows via the shared user inbox hook, supports dismissing items,
 * and opens deep-linked screens when a notification carries a safe target link.
 */
export default function ConstructionNotifications() {
  const navigate = useNavigate();
  const flavor = useFlavor();
  const [filter, setFilter] = useState("all");
  const {
    items,
    unreadCount,
    loading,
    markAsRead,
    dismiss,
    dismissAll,
  } = useNotificationInbox("user", { limit: 100 });

  const hasConstructionAndOther = useMemo(() => {
    const hasConstruction = items.some((item) => item.category === "construction");
    const hasOther = items.some((item) => item.category !== "construction");
    return hasConstruction && hasOther;
  }, [items]);

  const visibleItems = useMemo(() => {
    if (filter === "construction") {
      return items.filter((item) => item.category === "construction");
    }
    return items;
  }, [filter, items]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(flavor.home);
    }
  };

  const handleOpenItem = (item) => {
    if (!item.read) {
      markAsRead(item.id);
    }
    const target = safeTarget(item.link);
    if (!target) return;
    if (target.kind === "internal") {
      navigate(target.value);
    } else {
      window.open(target.value, "_blank", "noopener,noreferrer");
    }
  };

  const subtitle = loading
    ? "Loading…"
    : unreadCount > 0
      ? `${unreadCount} unread`
      : items.length > 0
        ? `${items.length} notification${items.length === 1 ? "" : "s"}`
        : "All caught up";

  return (
    <ConstructionPageShell showBottomNav={false}>
      <ConstructionPageHeader
        title="Notifications"
        subtitle={subtitle}
        onBack={handleBack}
        right={
          items.length > 0 ? (
            <button
              type="button"
              onClick={dismissAll}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 active:scale-95"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear all</span>
            </button>
          ) : null
        }
      />

      <div className="px-4 py-4 space-y-3">
        {hasConstructionAndOther && (
          <div className="flex items-center gap-2">
            {[
              { id: "all", label: `All (${items.length})` },
              {
                id: "construction",
                label: `Construction (${items.filter((i) => i.category === "construction").length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3 py-1 text-xs font-extrabold transition-colors ${
                  filter === tab.id
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200/80" />
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="No notifications yet"
            detail="Site visit updates, quotations, milestone progress, and important announcements will show up here."
            action={
              <button
                type="button"
                onClick={() => navigate(flavor.home)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white active:scale-95 transition-transform"
              >
                Back to home
              </button>
            }
          />
        ) : (
          <ul className="space-y-2.5">
            {visibleItems.map((item) => {
              const target = safeTarget(item.link);
              const isConstructionItem = item.category === "construction";
              const Icon = isConstructionItem ? HardHat : Bell;
              const timeLabel = formatRelativeTime(item.createdAt);

              return (
                <li key={item.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenItem(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleOpenItem(item);
                      }
                    }}
                    className={`group relative flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${
                      !item.read
                        ? "border-amber-300/90 bg-amber-50/40 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isConstructionItem
                          ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-1.5 min-w-0">
                          {!item.read && (
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-label="Unread" />
                          )}
                          <h2 className="line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">
                            {item.title}
                          </h2>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {timeLabel ? (
                            <span className="text-[11px] font-medium text-slate-400">{timeLabel}</span>
                          ) : null}
                          <button
                            type="button"
                            aria-label="Dismiss notification"
                            onClick={(e) => {
                              e.stopPropagation();
                              dismiss(item.id);
                            }}
                            className="rounded-full p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {item.message ? (
                        <p className="mt-1 text-xs font-medium leading-relaxed text-slate-600">
                          {item.message}
                        </p>
                      ) : null}

                      {target ? (
                        <div className="mt-2 flex items-center gap-1 text-[11px] font-extrabold text-amber-700">
                          <span>View details</span>
                          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ConstructionPageShell>
  );
}
