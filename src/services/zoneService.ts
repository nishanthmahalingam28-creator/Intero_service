
import { supabase } from "@/lib/supabase";

export interface ZoneOption {
  value: string;
  label: string;
}

function normalizeZoneName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

function createZoneValue(name: string): string {
  return normalizeZoneName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function listZones(): Promise<ZoneOption[]> {
  const { data, error } = await supabase
    .from("zone_options")
    .select("value, label")
    .order("label", { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []) as ZoneOption[];
}

export async function createZone(name: string): Promise<ZoneOption> {
  const label = normalizeZoneName(name);

  if (!label) {
    throw new Error("Please enter a zone name.");
  }

  const value = createZoneValue(label);

  if (!value) {
    throw new Error("Please enter a valid zone name.");
  }

  const { data: existingZones, error: findError } = await supabase
    .from("zone_options")
    .select("value, label");

  if (findError) throw new Error(findError.message);

  const existing = (existingZones ?? []).find(
    (zone) =>
      normalizeZoneName(zone.label).toLowerCase() === label.toLowerCase() ||
      zone.value === value,
  );

  if (existing) return existing as ZoneOption;

  const { data, error } = await supabase
    .from("zone_options")
    .insert({ value, label })
    .select("value, label")
    .single();

    if (error) {
    if (error.code === "23505") {
      const { data: duplicate, error: duplicateError } = await supabase
        .from("zone_options")
        .select("value, label")
        .eq("value", value)
        .maybeSingle();

      if (duplicateError) {
        throw new Error(duplicateError.message);
      }

      if (duplicate) return duplicate as ZoneOption;

      const { data: matchingZones, error: matchingError } = await supabase
        .from("zone_options")
        .select("value, label");

      if (matchingError) throw new Error(matchingError.message);

      const matching = (matchingZones ?? []).find(
        (zone) =>
          normalizeZoneName(zone.label).toLowerCase() === label.toLowerCase(),
      );

      if (matching) return matching as ZoneOption;
    }

    throw new Error(error.message);
  }

  return data as ZoneOption;
}
