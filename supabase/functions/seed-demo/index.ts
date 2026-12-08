import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

type Role = "super_admin" | "admin" | "engineer" | "customer";

function synthEmail(username: string): string {
  return `${username.toLowerCase()}@intero.local`;
}

async function ensureUser(
  adminClient: ReturnType<typeof createClient>,
  username: string,
  password: string,
  profile: {
    name: string;
    mobile: string;
    role: Role;
    designation: string;
    warehouseId?: string | null;
  },
): Promise<string> {
  const email = synthEmail(username);
  const { data: existing } = await adminClient
    .from("profiles")
    .select("id")
    .eq("username", username.toLowerCase())
    .maybeSingle();
  if (existing) return existing.id;

  const { data: newUser, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: profile.name, role: profile.role },
  });
  if (error) throw new Error(`create ${username}: ${error.message}`);

  const { error: pErr } = await adminClient.from("profiles").insert({
    id: newUser.user.id,
    name: profile.name,
    username: username.toLowerCase(),
    email,
    mobile: profile.mobile,
    role: profile.role,
    designation: profile.designation,
    status: "active",
    warehouse_id: profile.warehouseId ?? null,
  });
  if (pErr) throw new Error(`profile ${username}: ${pErr.message}`);

  return newUser.user.id;
}

async function ensureWarehouse(
  adminClient: ReturnType<typeof createClient>,
  code: string,
  name: string,
  city: string,
  state: string,
): Promise<string> {
  const { data: existing } = await adminClient
    .from("warehouses")
    .select("id")
    .eq("code", code)
    .maybeSingle();
  if (existing) return existing.id;
  const { data, error } = await adminClient
    .from("warehouses")
    .insert({
      name,
      code,
      city,
      state,
      country: "USA",
      status: "active",
      address: `${city}, ${state}`,
      phone: "",
      email: "",
    })
    .select("id")
    .single();
  if (error) throw new Error(`warehouse ${code}: ${error.message}`);
  return data.id;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const alreadySeeded = await adminClient
      .from("profiles")
      .select("id")
      .eq("username", "superadmin")
      .maybeSingle();

    if (!alreadySeeded.data) {
      await ensureUser(adminClient, "superadmin", "Admin@123", {
        name: "Vivek Super",
        mobile: "5550000001",
        role: "super_admin",
        designation: "Super Administrator",
        warehouseId: null,
      });
    }

    return new Response(
      JSON.stringify({
        seeded: true,
        accounts: [
          {
            username: "superadmin",
            password: "Admin@123",
            role: "super_admin",
          },
          { username: "admin", password: "Admin@123", role: "admin" },
          { username: "engineer", password: "Engineer@123", role: "engineer" },
          { username: "acme", password: "Customer@123", role: "customer" },
        ],
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
