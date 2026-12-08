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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const body = await req.json();
    const {
      name,
      username,
      password,
      mobile,
      role,
      designation,
      warehouseId,
      customerName,
      address,
      createdBy,
    } = body as {
      name?: string;
      username: string;
      password: string;
      mobile?: string;
      role: Role;
      designation?: string;
      warehouseId?: string;
      customerName?: string;
      address?: string;
      createdBy?: string;
    };

    if (!username || !password || !role) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const email = synthEmail(username);

    const isAdminCall = req.headers.has("Authorization");
    let callerRole: Role | null = null;
    let callerWarehouseId: string | null = null;

    if (isAdminCall) {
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
        .select("role, warehouse_id")
        .eq("id", callerUserId)
        .maybeSingle();
      callerRole = (callerProfile?.role ?? null) as Role | null;
      callerWarehouseId = (callerProfile?.warehouse_id ?? null) as
        | string
        | null;
    }

    // Check username uniqueness against BOTH profiles and profilecust.
    const checkClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: existingProfile } = await checkClient
      .from("profiles")
      .select("id")
      .eq("username", username.toLowerCase())
      .maybeSingle();
    if (existingProfile) {
      return new Response(
        JSON.stringify({ error: "This username is already taken." }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }
    const { data: existingProfileCust } = await checkClient
      .from("profilecust")
      .select("id")
      .eq("username", username.toLowerCase())
      .maybeSingle();
    if (existingProfileCust) {
      return new Response(
        JSON.stringify({ error: "This username is already taken." }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Check mobile number uniqueness for staff accounts
    if (role !== "customer" && mobile) {
      const { data: existingMobile } = await checkClient
        .from("profiles")
        .select("id")
        .eq("mobile", mobile.trim())
        .maybeSingle();

      if (existingMobile) {
        return new Response(
          JSON.stringify({
            error: "This mobile number is already registered.",
          }),
          {
            status: 400,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
          },
        );
      }
    }

    if (role === "customer") {
      // self-service: allowed without auth
    } else if (callerRole === "super_admin") {
      if (role === "admin") {
        const { count } = await createClient(supabaseUrl, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "admin")
          .eq("warehouse_id", warehouseId ?? null);
        if ((count ?? 0) > 0) {
          return new Response(
            JSON.stringify({
              error: "This warehouse already has a Service Administrator.",
            }),
            {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            },
          );
        }
      }
    } else if (callerRole === "admin") {
      if (
        role !== "engineer" ||
        (warehouseId && warehouseId !== callerWarehouseId)
      ) {
        return new Response(
          JSON.stringify({
            error:
              "Service admins can only create engineers in their own warehouse.",
          }),
          {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
    } else {
      return new Response(
        JSON.stringify({
          error: "Not authorized to create this account type.",
        }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    if (role !== "customer" && !name) {
      return new Response(JSON.stringify({ error: "Name is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (role === "customer") {
      if (!mobile) {
        return new Response(
          JSON.stringify({ error: "Mobile number is required." }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }
      if (!customerName || !customerName.trim()) {
        return new Response(JSON.stringify({ error: "Name is required." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const cleanMobile = mobile.trim();

      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      // Step 1: confirm the mobile exists in `customers`.
      const { data: matches, error: matchError } = await adminClient
        .from("customers")
        .select("id, customer_name, mobile, warehouse_id")
        .eq("mobile", cleanMobile)
        .eq("is_deleted", false);

      if (matchError) {
        return new Response(JSON.stringify({ error: matchError.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!matches || matches.length === 0) {
        return new Response(
          JSON.stringify({
            error:
              "Mobile number not registered. Please contact your nearest service centre.",
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      // Step 2: check that a profilecust account does not already exist for this mobile.
      const { data: existingCust } = await adminClient
        .from("profilecust")
        .select("id")
        .eq("mobile", cleanMobile)
        .maybeSingle();
      if (existingCust) {
        return new Response(
          JSON.stringify({
            error: "Account already exists. Please login.",
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      // Create the auth user.
      const { data: newUser, error: createError } =
        await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { name: customerName.trim(), role },
        });

      if (createError || !newUser?.user) {
        return new Response(
          JSON.stringify({
            error: createError?.message || "User creation failed",
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
      }

      // Step 3: insert into profilecust
      const { error: profileCustError } = await adminClient
        .from("profilecust")
        .insert({
          auth_user_id: newUser.user.id,
          customer_id: matches[0].id,
          customer_name: customerName.trim(),
          username: username.toLowerCase(),
          mobile: cleanMobile,
          email,
          status: "active",
        });

      if (profileCustError) {
        return new Response(
          JSON.stringify({ error: profileCustError.message }),
          {
            status: 500,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
          },
        );
      }

      // Step 4: check matching customers
      const { data: existingCustomers, error: existingError } =
        await adminClient
          .from("customers")
          .select("id, customer_code, mobile, auth_user_id")
          .eq("mobile", cleanMobile);

      if (existingError) {
        return new Response(JSON.stringify({ error: existingError.message }), {
          status: 500,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        });
      }

      // Step 5: update all matching customer records
      const { data: updatedCustomers, error: customerUpdateError } =
        await adminClient
          .from("customers")
          .update({
            auth_user_id: newUser.user.id,
          })
          .eq("mobile", cleanMobile)
          .select();

      if (customerUpdateError) {
        return new Response(
          JSON.stringify({ error: customerUpdateError.message }),
          {
            status: 500,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
          },
        );
      }

      // Debug response
      return new Response(
        JSON.stringify({
          success: true,
          userId: newUser.user.id,
          mobile: cleanMobile,
          existingCustomers,
          updatedCustomers,
        }),
        {
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: newUser, error: createError } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name, role },
      });

    if (createError || !newUser?.user) {
      return new Response(
        JSON.stringify({
          error: createError?.message || "User creation failed",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const { error: profileError } = await adminClient.from("profiles").insert({
      id: newUser.user.id,
      name,
      username: username.toLowerCase(),
      email,
      mobile: mobile ? mobile.trim() : null,
      role,
      designation: designation ?? null,
      status: "active",
      warehouse_id:
        role === "super_admin"
          ? null
          : (warehouseId ?? callerWarehouseId ?? null),
      created_by: createdBy,
    });

    if (profileError) {
      return new Response(JSON.stringify({ error: profileError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ id: newUser.user.id, username }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
