import { supabase } from "@/lib/supabase";

export interface LocationOption {
  code: number;
  name: string;
}

async function fetchLocations(
  type: "states" | "districts",
  stateCode?: number,
): Promise<LocationOption[]> {
  const { data, error } = await supabase.functions.invoke(
    "india-lgd",
    {
      body: {
        type,
        stateCode,
      },
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!Array.isArray(data?.data)) {
    throw new Error("Unable to load locations");
  }

  return data.data;
}

export function getStates(): Promise<LocationOption[]> {
  return fetchLocations("states");
}

export function getDistricts(
  stateCode: number,
): Promise<LocationOption[]> {
  return fetchLocations("districts", stateCode);
}