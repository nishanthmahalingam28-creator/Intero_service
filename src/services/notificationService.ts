import { supabase } from "@/lib/supabase";

export interface ServiceNotification {
  id: string;
  title: string;
  message: string;
  record_code: string;
  warehouse_name: string;
  target_path: string;
  created_at: string;
  read_at: string | null;
  cleared_at: string | null;
}

const TABLE = "service_notifications";

export async function listNotifications(userId: string) {
  const [items, unread] = await Promise.all([
    supabase.from(TABLE)
      .select("id,title,message,record_code,warehouse_name,target_path,created_at,read_at,cleared_at")
      .eq("recipient_id", userId)
      .is("cleared_at", null)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from(TABLE)
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", userId)
      .is("cleared_at", null)
      .is("read_at", null),
  ]);
  if (items.error) throw items.error;
  if (unread.error) throw unread.error;
  return {
    items: (items.data ?? []) as ServiceNotification[],
    unreadCount: unread.count ?? 0,
  };
}

export async function markNotificationRead(userId: string, id: string) {
  const { error } = await supabase.from(TABLE)
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId).eq("id", id)
    .is("read_at", null).is("cleared_at", null);
  if (error) throw error;
}

export async function markAllNotificationsRead(userId: string) {
  const { error } = await supabase.from(TABLE)
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId).is("read_at", null).is("cleared_at", null);
  if (error) throw error;
}

export async function clearAllNotifications(userId: string) {
  const { error } = await supabase.from(TABLE)
    .update({ cleared_at: new Date().toISOString() })
    .eq("recipient_id", userId).is("cleared_at", null);
  if (error) throw error;
}
