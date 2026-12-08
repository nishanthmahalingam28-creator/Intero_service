/*
  Global serial-number duplicate check.

  Serial numbers must be unique across all warehouses. Product name, brand, and
  model may repeat. Uses SECURITY DEFINER so admins can detect duplicates even
  when RLS scopes their normal SELECT to one warehouse.
*/

CREATE OR REPLACE FUNCTION public.product_serial_number_exists(
  p_serial_number text,
  p_exclude_product_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF app_role() NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NULLIF(TRIM(p_serial_number), '') IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.products
    WHERE is_deleted = false
      AND lower(trim(coalesce(serial_number, ''))) = lower(trim(p_serial_number))
      AND (p_exclude_product_id IS NULL OR id <> p_exclude_product_id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.product_serial_number_exists(text, uuid) TO authenticated;

-- Keep legacy RPC compatible: serial-only check.
CREATE OR REPLACE FUNCTION public.product_registration_exists(
  p_product_name text,
  p_brand text,
  p_model text,
  p_serial_number text,
  p_exclude_product_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  RETURN public.product_serial_number_exists(p_serial_number, p_exclude_product_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.product_registration_exists(text, text, text, text, uuid) TO authenticated;
