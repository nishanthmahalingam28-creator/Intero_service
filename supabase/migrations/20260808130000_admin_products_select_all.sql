/*
  Allow warehouse admins to read products from all warehouses.

  Required for global duplicate registration checks (product + brand + model + serial).
  Customer/product list screens remain warehouse-scoped in application code.
*/

DROP POLICY IF EXISTS "products_select" ON public.products;

CREATE POLICY "products_select" ON public.products FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR app_role() = 'admin'
    OR (app_role() = 'engineer' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND customer_id = ANY (app_customer_ids()))
  );
