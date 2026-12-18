import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: corsHeaders,
    });
  }

  if (req.method !== "POST") {
    return respond({ error: "Method not allowed" }, 405);
  }

  try {
    const authHeader =
      req.headers.get("Authorization") ?? "";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      {
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
      },
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return respond({ error: "Unauthorized" }, 401);
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (
      profile?.role !== "admin" &&
      profile?.role !== "super_admin"
    ) {
      return respond({ error: "Access denied" }, 403);
    }

    const apiKey = Deno.env.get("INDIA_LGD_API_KEY");

    if (!apiKey) {
      return respond({ error: "API key not configured" }, 500);
    }

    const { type, stateCode } = await req.json();

    let url = "https://api.dharun.dev/v1/lgd/";

    if (type === "states") {
      url += "states";
    } else if (
      type === "districts" &&
      /^[1-9]\d*$/.test(String(stateCode))
    ) {
      url += `districts?state=${encodeURIComponent(stateCode)}`;
    } else {
      return respond({ error: "Invalid request" }, 400);
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return respond({ error: "Location API unavailable" }, 502);
    }

    const result = await response.json();

    if (!Array.isArray(result.data)) {
      return respond({ error: "Invalid location data" }, 502);
    }

    return respond({
      data: result.data,
    });
  } catch {
    return respond({ error: "Unable to fetch locations" }, 500);
  }
});