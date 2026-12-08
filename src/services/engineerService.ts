import { supabase } from '@/lib/supabase';
import type { Profile, Role, Warehouse } from '@/types';

export async function listEngineers(warehouseId?: string): Promise<Profile[]> {
  let query = supabase
    .from('profiles')
    .select('*, warehouse:warehouses(id,name,code)')
    .eq('role', 'engineer')
    .eq('is_deleted', false)
    .order('name', { ascending: true });
  if (warehouseId) query = query.eq('warehouse_id', warehouseId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Profile[];
}

export async function listAdmins(warehouseId?: string): Promise<Profile[]> {
  let query = supabase
    .from('profiles')
    .select('*, warehouse:warehouses(id,name,code)')
    .eq('role', 'admin')
    .eq('is_deleted', false)
    .order('name', { ascending: true });
  if (warehouseId) query = query.eq('warehouse_id', warehouseId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Profile[];
}

export async function listStaffByRole(role: Role, warehouseId?: string): Promise<Profile[]> {
  let query = supabase
    .from('profiles')
    .select('*, warehouse:warehouses(id,name,code)')
    .eq('role', role)
    .eq('is_deleted', false)
    .order('name', { ascending: true });
  if (warehouseId) query = query.eq('warehouse_id', warehouseId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Profile[];
}

export interface EngineerStats {
  profile: Profile;
  active: number;
  intermediate: number;
  waiting: number;
  completed: number;
  closed: number;
}

export async function listEngineersWithStats(warehouseId?: string): Promise<EngineerStats[]> {
  const engineers = await listEngineers(warehouseId);
  if (engineers.length === 0) return [];

  const { data: ticketData, error } = await supabase
    .from('tickets')
    .select('engineer_id, status')
    .not('engineer_id', 'is', null);

  if (error) throw new Error(error.message);

  const counts: Record<string, { active: number; intermediate: number; waiting: number; completed: number; closed: number }> = {};
  for (const row of ticketData as { engineer_id: string; status: string }[]) {
    const e = row.engineer_id;
    if (!counts[e]) counts[e] = { active: 0, intermediate: 0, waiting: 0, completed: 0, closed: 0 };
    if (row.status === 'active') counts[e].active += 1;
    else if (row.status === 'intermediate') counts[e].intermediate += 1;
    else if (row.status === 'waiting') counts[e].waiting += 1;
    else if (row.status === 'completed') counts[e].completed += 1;
    else if (row.status === 'closed') counts[e].closed += 1;
  }

  return engineers.map((profile) => ({
    profile,
    active: counts[profile.id]?.active ?? 0,
    intermediate: counts[profile.id]?.intermediate ?? 0,
    waiting: counts[profile.id]?.waiting ?? 0,
    completed: counts[profile.id]?.completed ?? 0,
    closed: counts[profile.id]?.closed ?? 0,
  }));
}

export async function getEngineer(id: string): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*, warehouse:warehouses(id,name,code)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Engineer not found');
  return data as Profile;
}

export interface WarehouseWithCounts extends Warehouse {
  engineer_count: number;
  customer_count: number;
  ticket_count: number;
  open_tickets: number;
  closed_tickets: number;
  cancelled_tickets: number;
}

export async function listWarehousesWithCounts(): Promise<WarehouseWithCounts[]> {
  const { data: whs, error: whErr } = await supabase
    .from('warehouses')
    .select('*')
    .eq('is_deleted', false)
    .order('created_at', { ascending: true });
  if (whErr) throw new Error(whErr.message);
  const warehouses = (whs ?? []) as Warehouse[];

  const [{ data: eng }, { data: cust }, { data: tix }] = await Promise.all([
    supabase.from('profiles').select('warehouse_id').eq('role', 'engineer').eq('is_deleted', false),
    supabase.from('customers').select('warehouse_id').eq('is_deleted', false),
    supabase.from('tickets').select('warehouse_id, status').eq('is_deleted', false),
  ]);

  const engBy: Record<string, number> = {};
  for (const r of (eng ?? []) as { warehouse_id: string | null }[]) {
    if (r.warehouse_id) engBy[r.warehouse_id] = (engBy[r.warehouse_id] ?? 0) + 1;
  }
  const custBy: Record<string, number> = {};
  for (const r of (cust ?? []) as { warehouse_id: string | null }[]) {
    if (r.warehouse_id) custBy[r.warehouse_id] = (custBy[r.warehouse_id] ?? 0) + 1;
  }
  const tixBy: Record<string, { total: number; open: number; closed: number; cancelled: number; }> = {};
  for (const r of (tix ?? []) as { warehouse_id: string | null; status: string }[]) {
    if (!r.warehouse_id) continue;
    if (!tixBy[r.warehouse_id]) {
  tixBy[r.warehouse_id] = {
    total: 0,
    open: 0,
    closed: 0,
    cancelled: 0,
  };
}

tixBy[r.warehouse_id].total += 1;

if (r.status === 'closed') {
  tixBy[r.warehouse_id].closed += 1;
} else if (r.status === 'cancelled') {
  tixBy[r.warehouse_id].cancelled += 1;
} else {
  tixBy[r.warehouse_id].open += 1;
}
  }

  return warehouses.map((w) => ({
  ...w,
  engineer_count: engBy[w.id] ?? 0,
  customer_count: custBy[w.id] ?? 0,
  ticket_count: tixBy[w.id]?.total ?? 0,
  open_tickets: tixBy[w.id]?.open ?? 0,
  closed_tickets: tixBy[w.id]?.closed ?? 0,
  cancelled_tickets: tixBy[w.id]?.cancelled ?? 0,
}));
}
