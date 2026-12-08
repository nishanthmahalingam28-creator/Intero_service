// Generates the next sequential human-readable code for a given prefix.
// Fetches the highest existing matching code and increments the numeric suffix.
import { supabase } from '@/lib/supabase';
//throw new Error("USING THIS CODES.TS");
async function nextCode(table: string, codeColumn: string, prefix: string): Promise<string> {
  const { data, error } = await supabase
    .from(table)
    .select(codeColumn)
    .like(codeColumn, `${prefix}%`)
    .order(codeColumn, { ascending: false })
    .limit(1);

  if (error) throw error;

  let next = 1;
  if (data && data.length > 0) {
    const last = (data[0] as unknown as Record<string, string>)[codeColumn] as string;
    const match = last.match(/(\d+)$/);
    if (match) next = parseInt(match[1], 10) + 1;
  }
  return `${prefix}${String(next).padStart(4, '0')}`;
}

/* ---------- Customer ---------- */

export async function generateCustomerCode(
  warehouseCode: string
): Promise<string> {

  const prefix = `${warehouseCode.replace(/-/g, "")}-CUST-`;

  return nextCode(
    "customers",
    "customer_code",
    prefix
  );
}

/* ---------- Product ---------- */

export async function generateProductCode(
  warehouseCode: string
): Promise<string> {

  const prefix = `${warehouseCode.replace(/-/g, "")}-PROD-`;

  return nextCode(
    "products",
    "product_code",
    prefix
  );
}

/* ---------- Ticket ---------- */

export async function generateTicketCode(
  warehouseCode: string
): Promise<string> {
  const { data, error } = await supabase.rpc(
    'get_next_ticket_code',
    {
      p_warehouse_code: warehouseCode,
    }
  );

  if (error) {
    throw new Error(
      `Failed to generate ticket code: ${error.message}`
    );
  }

  if (!data) {
    throw new Error('Failed to generate ticket code');
  }

  return data as string;
}

export function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
