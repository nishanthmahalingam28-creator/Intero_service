-- Allow engineers to see other engineers in the same warehouse (for transfer suggestions)
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR id = auth.uid()
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND warehouse_id = app_warehouse_id() AND role = 'engineer')
  );