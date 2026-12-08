import { supabase } from '@/lib/supabase';
import type { Warehouse } from '@/types';

export async function listWarehouses(includeInactive = true): Promise<Warehouse[]> {
  let query = supabase
    .from('warehouses')
    .select('*')
    .eq('is_deleted', false)
    .order('created_at', { ascending: true });
  if (!includeInactive) query = query.eq('status', 'active');
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Warehouse[];
}

export async function getWarehouse(id: string): Promise<Warehouse> {
  const { data, error } = await supabase
    .from('warehouses')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Warehouse not found');
  return data as Warehouse;
}

export async function createWarehouse(input: {
  name: string;
  code: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  phone?: string;
  email?: string;
}): Promise<Warehouse> {
  const { data, error } = await supabase
    .from('warehouses')
    .insert({
      name: input.name,
      code: input.code.toUpperCase(),
      address: input.address ?? '',
      city: input.city ?? '',
      state: input.state ?? '',
      country: input.country ?? '',
      phone: input.phone ?? '',
      email: input.email ?? '',
      status: 'active',
    })
    .select()
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Failed to create warehouse');
  return data as Warehouse;
}

export async function updateWarehouse(id: string, input: Partial<{
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
  email: string;
  status: 'active' | 'inactive';
}>): Promise<Warehouse> {
  const patch: Record<string, unknown> = { ...input };
  if (input.code) patch.code = input.code.toUpperCase();
  const { data, error } = await supabase
    .from('warehouses')
    .update(patch)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Warehouse not found');
  return data as Warehouse;
}

export async function softDeleteWarehouse(id: string): Promise<void> {
  const { error } = await supabase
    .from('warehouses')
    .update({ is_deleted: true, deleted_at: new Date().toISOString(), status: 'inactive' })
    .eq('id', id);
  if (error) throw new Error(error.message);
}
