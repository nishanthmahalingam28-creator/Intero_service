import { supabase } from "@/lib/supabase";
import type { Profile, Role } from "@/types";

type AccountLookupRole = Extract<Role, "admin" | "engineer" | "customer">;

export async function signIn(
  username: string,
  password: string,
): Promise<Profile> {
  const cleanUsername = username.trim().toLowerCase();

  // Check admin profiles first
  let { data: profile } = await supabase
    .from("profiles")
    .select("email")
    .eq("username", cleanUsername)
    .maybeSingle();

  // If not found, check customer profiles
  if (!profile) {
    const { data: customer } = await supabase
      .from("profilecust")
      .select("email")
      .eq("username", cleanUsername)
      .maybeSingle();

    profile = customer;
  }

  const email = profile?.email ?? `${cleanUsername}@intero.local`;

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) throw new Error(error.message);

  if (!data.user) throw new Error("No user returned");

  const fetchedProfile = await fetchProfile(data.user.id);

  if (fetchedProfile.status === "inactive") {
    await supabase.auth.signOut();
    throw new Error("Your account is inactive. Contact an administrator.");
  }

  return fetchedProfile;
}

export async function fetchProfile(userId: string): Promise<Profile> {
  // Staff
  const { data: admin, error: adminError } = await supabase
    .from("profiles")
    .select("*, warehouse:warehouses(id,name,code)")
    .eq("id", userId)
    .maybeSingle();

  if (adminError) throw new Error(adminError.message);

  if (admin) {
    return admin as Profile;
  }

  // Customer
  const { data: customer, error: customerError } = await supabase
    .from("profilecust")
    .select("*")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (customerError) throw new Error(customerError.message);

  if (customer) {
    return {
      ...customer,
      id: customer.auth_user_id,
      role: "customer",
      warehouse: null,
      warehouse_id: null,
      designation: null,
      name: customer.customer_name,
    } as Profile;
  }

  throw new Error("Profile not found.");
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getCurrentSession(): Promise<Profile | null> {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.user) return null;
  try {
    return await fetchProfile(data.session.user.id);
  } catch {
    return null;
  }
}

export async function findUsernameByMobile(
  mobile: string,
  role: AccountLookupRole,
): Promise<string | null> {
  const cleanMobile = mobile.trim();
  if (!cleanMobile) return null;

  if (role === "customer") {
    const { data, error } = await supabase
      .from("profilecust")
      .select("username")
      .eq("mobile", cleanMobile)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data?.username as string | null) ?? null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("username")
    .eq("mobile", cleanMobile)
    .eq("role", role)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data?.username as string | null) ?? null;
}

export async function resetPasswordByIdentity(input: {
  username: string;
  mobile: string;
  role: AccountLookupRole;
  newPassword: string;
}): Promise<void> {
  const cleanUsername = input.username.trim().toLowerCase();
  const cleanMobile = input.mobile.trim();

  if (!cleanUsername || !cleanMobile || !input.newPassword) {
    throw new Error("Username, mobile number, and new password are required.");
  }

  let targetUserId: string | null = null;

  if (input.role === "customer") {
    const { data, error } = await supabase
      .from("profilecust")
      .select("auth_user_id")
      .eq("username", cleanUsername)
      .eq("mobile", cleanMobile)
      .maybeSingle();

    if (error) throw new Error(error.message);
    targetUserId = (data?.auth_user_id as string | null) ?? null;
  } else {
    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", cleanUsername)
      .eq("mobile", cleanMobile)
      .eq("role", input.role)
      .maybeSingle();

    if (error) throw new Error(error.message);
    targetUserId = (data?.id as string | null) ?? null;
  }

  if (!targetUserId) {
    throw new Error(
      "No matching account found for the provided username and mobile number.",
    );
  }

  await resetUserPassword(targetUserId, input.newPassword);
}

export async function resetPassword(username: string): Promise<void> {
  const cleanUsername = username.trim().toLowerCase();

  const { data: staffProfile } = await supabase
    .from("profiles")
    .select("email")
    .eq("username", cleanUsername)
    .maybeSingle();

  const { data: customerProfile } = await supabase
    .from("profilecust")
    .select("email")
    .eq("username", cleanUsername)
    .maybeSingle();

  const email =
    customerProfile?.email ??
    staffProfile?.email ??
    `${cleanUsername}@intero.local`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) throw new Error(error.message);
}

export async function registerCustomer(input: {
  name: string;
  username: string;
  password: string;
  mobile: string;
  address: string;
}): Promise<void> {
  const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`;
  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    },
    body: JSON.stringify({
      role: "customer",
      username: input.username.trim(),
      password: input.password,
      mobile: input.mobile,
      customerName: input.name,
      address: input.address,
    }),
  });
  const json = await res.json();
  if (!res.ok)
    throw new Error(json.error ?? `Registration failed (${res.status})`);
}

export async function createUserAccount(input: {
  name: string;
  username: string;
  password: string;
  mobile?: string;
  role: Role;
  designation?: string;
  warehouseId?: string | null;
  createdBy?: string;
}): Promise<{ id: string; username: string }> {
  const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`;
  const { data: session } = await supabase.auth.getSession();
  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.session?.access_token ?? ""}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    },
    body: JSON.stringify(input),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  if (!json.id) throw new Error("Unexpected response from create-user");
  return { id: json.id, username: json.username };
}

export async function resetUserPassword(
  targetUserId: string,
  newPassword: string,
): Promise<void> {
  const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reset-password`;
  const { data: session } = await supabase.auth.getSession();
  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.session?.access_token ?? ""}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    },
    body: JSON.stringify({ targetUserId, newPassword }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
}

export async function updateProfile(
  id: string,
  updates: Partial<
    Pick<
      Profile,
      "name" | "username" | "mobile" | "designation" | "status" | "warehouse_id"
    >
  >,
): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", id)
    .select("*, warehouse:warehouses(id,name,code)")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Profile not found");
  return data as Profile;
}
