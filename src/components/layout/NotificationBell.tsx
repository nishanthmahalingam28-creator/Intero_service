import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Check, CheckCheck, RefreshCw, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { formatDateTime } from "@/utils/format";
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  clearAllNotifications,
  type ServiceNotification,
} from "@/services/notificationService";

const POLL_INTERVAL_MS = 20000;

function messageOf(error: unknown) {
  return error && typeof error === "object" && "message" in error
    ? String(error.message)
    : "Unable to load or update notifications.";
}

export default function NotificationBell() {
  const { profile } = useAuth();
  const userId = profile?.id ?? "";
  const role = profile?.role;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ServiceNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef(0);

  const invalidateRequests = useCallback(() => {
    requestRef.current++;
  }, []);

  const load = useCallback(async (showLoading = false) => {
    if (!userId) return;
    const request = ++requestRef.current;
    if (showLoading) setLoading(true);
    try {
      const result = await listNotifications(userId);
      if (request !== requestRef.current) return;
      setItems(result.items);
      setUnreadCount(result.unreadCount);
      setError("");
    } catch (err) {
      if (request === requestRef.current) setError(messageOf(err));
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    void load(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const queueRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void load(); }, 150);
    };
    const channel = supabase.channel("service-notifications-" + userId + "-" + crypto.randomUUID())
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "service_notifications",
        filter: "recipient_id=eq." + userId,
      }, queueRefresh)
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "service_notifications",
        filter: "recipient_id=eq." + userId,
      }, queueRefresh)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") queueRefresh();
      });
    const onFocus = () => { void load(); };
    window.addEventListener("focus", onFocus);
    const poll = setInterval(onFocus, POLL_INTERVAL_MS);
    return () => {
      invalidateRequests();
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId, load, invalidateRequests]);

  useEffect(() => {
    const onOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  const canNavigate = (path: string) => {
    const prefix = role === "super_admin" ? "/super" : role === "customer" ? "/portal" :
      role === "admin" ? "/admin" : role === "engineer" ? "/engineer" : "";
    return Boolean(prefix && (path === prefix || path.startsWith(prefix + "/")));
  };

  const run = async (action: () => Promise<void>) => {
    if (busy || !userId) return false;
    setBusy(true);
    try {
      await action();
      await load();
      return true;
    } catch (err) {
      setError(messageOf(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openItem = async (item: ServiceNotification) => {
    if (!item.read_at && !(await run(() => markNotificationRead(userId, item.id)))) return;
    if (canNavigate(item.target_path)) {
      setOpen(false);
      navigate(item.target_path);
    }
  };

  if (!userId) return null;
  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button" title="Notifications" aria-label="Notifications" aria-expanded={open}
        className="relative inline-flex items-center justify-center rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        onClick={() => { setOpen(!open); if (!open) void load(items.length === 0); }}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed left-2 right-2 top-16 z-50 mt-2 rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:w-96 sm:max-w-[calc(100vw-2rem)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{unreadCount ? unreadCount + " unread" : "All caught up"}</p>
            </div>
            <button type="button" disabled={busy || !unreadCount}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-teal-600 hover:bg-teal-50 disabled:opacity-40 dark:text-teal-400 dark:hover:bg-slate-800"
              onClick={() => void run(() => markAllNotificationsRead(userId))}>
              <CheckCheck className="h-4 w-4" /> Mark All as Read
            </button>
          </div>
          {error && (
            <div role="alert" className="flex items-center justify-between gap-2 bg-rose-50 px-4 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              <span>{error}</span>
              <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => void load(true)}>
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          )}
          <div className="max-h-[min(24rem,60vh)] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {loading && items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">Loading notifications...</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">No notifications yet.</p>
            ) : items.map((item) => (
              <div key={item.id} className={item.read_at ? "px-4 py-3" : "bg-teal-50/60 px-4 py-3 dark:bg-teal-950/25"}>
                <button type="button" disabled={busy} onClick={() => void openItem(item)}
                  className="block w-full text-left disabled:opacity-60">
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">{item.title}</span>
                    <span className={item.read_at ? "text-[10px] text-slate-500" : "rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:bg-teal-900 dark:text-teal-300"}>
                      {item.read_at ? "Read" : "Unread"}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{item.message}</span>
                  <span className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.record_code && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800">{item.record_code}</span>}
                    {item.warehouse_name && <span>{item.warehouse_name}</span>}
                    <span>{formatDateTime(item.created_at)}</span>
                  </span>
                </button>
                {!item.read_at && (
                  <button type="button" disabled={busy} onClick={() => void run(() => markNotificationRead(userId, item.id))}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:underline disabled:opacity-40 dark:text-teal-400">
                    <Check className="h-3.5 w-3.5" /> Mark as Read
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-end border-t border-slate-200 p-2 dark:border-slate-800">
            <button type="button" disabled={busy || items.length === 0}
              onClick={() => { if (window.confirm("Clear all notifications?")) void run(() => clearAllNotifications(userId)); }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800">
              <Trash2 className="h-3.5 w-3.5" /> Clear All
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
