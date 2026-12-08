-- Allow customers to see the profile of the engineer assigned to their tickets.
-- Without this, the engineer join on tickets returns null for customer-facing
-- queries because profiles RLS only lets customers read their own row.
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR id = auth.uid()
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND warehouse_id = app_warehouse_id() AND role = 'engineer')
    OR (
      app_role() = 'customer'
      AND EXISTS (
        SELECT 1 FROM public.tickets t
        WHERE t.engineer_id = profiles.id
          AND t.customer_id = app_customer_id()
      )
    )
  );