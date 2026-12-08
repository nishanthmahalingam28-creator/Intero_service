import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function normalizeSerial(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");

    let callerUserId: string | null = null;
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      callerUserId = payload.sub ?? null;
    } catch {
      // ignore decode errors
    }

    if (!callerUserId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerProfile } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", callerUserId)
      .maybeSingle();

    const callerRole = callerProfile?.role ?? null;
    if (callerRole !== "super_admin" && callerRole !== "admin") {
      return new Response(JSON.stringify({ error: "Not authorized" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const {
      serialNumber,
      productName,
      brand,
      model,
      excludeProductId,
    } = await req.json() as {
      serialNumber?: string;
      productName?: string;
      brand?: string;
      model?: string;
      excludeProductId?: string | null;
    };

    const serial = serialNumber?.trim() ?? "";
    if (!serial) {
      return new Response(JSON.stringify({ exists: false }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const target = normalizeSerial(serial);

    const { data, error } = await adminClient
      .from("products")
  .select("id")
  .eq("is_deleted", false)
  .eq("serial_number", serial)
  .eq("product_name", productName?.trim() ?? "")
  .eq("brand", brand?.trim() ?? "")
  .eq("model", model?.trim() ?? "");

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const exists = (data ?? []).some((row) =>
  !(excludeProductId && row.id === excludeProductId)
);

    return new Response(JSON.stringify({ exists }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
