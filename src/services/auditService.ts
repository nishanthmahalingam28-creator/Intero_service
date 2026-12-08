import { supabase } from '@/lib/supabase';
import type { AuditLog } from '@/types';

export async function logAudit(input: {
  action: string;
  entityType?: string;
  entityId?: string;
  warehouseId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await supabase.from('audit_logs').insert({
    action: input.action,
    entity_type: input.entityType ?? '',
    entity_id: input.entityId ?? null,
    warehouse_id: input.warehouseId ?? null,
    metadata: input.metadata ?? {},
  });
  if (error) {
    // Audit logging is best-effort: never block the user action.
    console.warn('audit log failed', error.message);
  }
}

export async function listAuditLogs(limit = 100): Promise<AuditLog[]> {
  let query = supabase
    .from('audit_logs')
    .select('*, actor:profiles!audit_logs_actor_id_fkey(id,name,role), warehouse:warehouses(id,name,code)')
    .order('created_at', { ascending: false })
    .limit(limit);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as AuditLog[];
}
