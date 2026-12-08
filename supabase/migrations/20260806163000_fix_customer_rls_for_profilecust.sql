/*
  Fix customer-facing RLS so authenticated customers can read their own data
  even when their account is stored in profilecust rather than in profiles.

  This migration:
  - makes app_role() return 'customer' for auth users that exist in profilecust
  - resolves the customer record(s) via profilecust.customer_id or profilecust.mobile
  - updates customer-facing policies to use those resolved customer ids
*/

CREATE OR REPLACE FUNCTION public.app_role()
RETURNS text LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1),
    (SELECT 'customer' FROM public.profilecust WHERE auth_user_id = auth.uid() LIMIT 1)
  );
$$;

CREATE OR REPLACE FUNCTION public.app_warehouse_id()
RETURNS uuid LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT warehouse_id
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.app_customer_id()
RETURNS uuid LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT c.id
  FROM public.customers c
  WHERE c.is_deleted = false
    AND (
      c.auth_user_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.profilecust pc
        WHERE pc.auth_user_id = auth.uid()
          AND (
            (pc.customer_id IS NOT NULL AND c.id = pc.customer_id)
            OR (pc.mobile IS NOT NULL AND c.mobile = pc.mobile)
          )
      )
    )
  ORDER BY c.created_at
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.app_customer_ids()
RETURNS uuid[] LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT COALESCE(
    ARRAY(
      SELECT c.id
      FROM public.customers c
      WHERE c.is_deleted = false
        AND (
          c.auth_user_id = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.profilecust pc
            WHERE pc.auth_user_id = auth.uid()
              AND (
                (pc.customer_id IS NOT NULL AND c.id = pc.customer_id)
                OR (pc.mobile IS NOT NULL AND c.mobile = pc.mobile)
              )
          )
        )
      ORDER BY c.created_at
    ),
    ARRAY[]::uuid[]
  );
$$;

-- Customers
DROP POLICY IF EXISTS "customers_select" ON public.customers;
DROP POLICY IF EXISTS "customers_insert" ON public.customers;
DROP POLICY IF EXISTS "customers_update" ON public.customers;
DROP POLICY IF EXISTS "customers_delete" ON public.customers;

CREATE POLICY "customers_select" ON public.customers FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() IN ('admin','engineer') AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND id = ANY (app_customer_ids()))
  );

CREATE POLICY "customers_insert" ON public.customers FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND auth_user_id = auth.uid())
  );

CREATE POLICY "customers_update" ON public.customers FOR UPDATE TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND id = ANY (app_customer_ids()))
  )
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND id = ANY (app_customer_ids()))
  );

CREATE POLICY "customers_delete" ON public.customers FOR DELETE TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()));

-- Products
DROP POLICY IF EXISTS "products_select" ON public.products;
DROP POLICY IF EXISTS "products_insert" ON public.products;
DROP POLICY IF EXISTS "products_update" ON public.products;
DROP POLICY IF EXISTS "products_delete" ON public.products;

CREATE POLICY "products_select" ON public.products FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() IN ('admin','engineer') AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND customer_id = ANY (app_customer_ids()))
  );

CREATE POLICY "products_insert" ON public.products FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
  );

CREATE POLICY "products_update" ON public.products FOR UPDATE TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()))
  WITH CHECK (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()));

CREATE POLICY "products_delete" ON public.products FOR DELETE TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()));

-- Tickets
DROP POLICY IF EXISTS "tickets_select" ON public.tickets;
DROP POLICY IF EXISTS "tickets_insert" ON public.tickets;
DROP POLICY IF EXISTS "tickets_update" ON public.tickets;
DROP POLICY IF EXISTS "tickets_delete" ON public.tickets;

CREATE POLICY "tickets_select" ON public.tickets FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND engineer_id = auth.uid())
    OR (app_role() = 'customer' AND customer_id = ANY (app_customer_ids()))
  );

CREATE POLICY "tickets_insert" ON public.tickets FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND customer_id = ANY (app_customer_ids()))
  );

CREATE POLICY "tickets_update" ON public.tickets FOR UPDATE TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND engineer_id = auth.uid())
  )
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND engineer_id = auth.uid())
  );

CREATE POLICY "tickets_delete" ON public.tickets FOR DELETE TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()));

-- Ticket history
DROP POLICY IF EXISTS "ticket_history_select" ON public.ticket_history;
DROP POLICY IF EXISTS "ticket_history_insert" ON public.ticket_history;
DROP POLICY IF EXISTS "ticket_history_update" ON public.ticket_history;
DROP POLICY IF EXISTS "ticket_history_delete" ON public.ticket_history;

CREATE POLICY "ticket_history_select" ON public.ticket_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tickets t
      WHERE t.id = ticket_history.ticket_id
        AND (
          app_role() = 'super_admin'
          OR (app_role() = 'admin' AND t.warehouse_id = app_warehouse_id())
          OR (app_role() = 'engineer' AND t.engineer_id = auth.uid())
          OR (app_role() = 'customer' AND t.customer_id = ANY (app_customer_ids()))
        )
    )
  );

CREATE POLICY "ticket_history_insert" ON public.ticket_history FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tickets t
      WHERE t.id = ticket_history.ticket_id
        AND (
          app_role() = 'super_admin'
          OR (app_role() = 'admin' AND t.warehouse_id = app_warehouse_id())
          OR (app_role() = 'engineer' AND t.engineer_id = auth.uid())
          OR (app_role() = 'customer' AND t.customer_id = ANY (app_customer_ids()))
        )
    )
  );

CREATE POLICY "ticket_history_update" ON public.ticket_history FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tickets t
      WHERE t.id = ticket_history.ticket_id
        AND (app_role() = 'super_admin' OR (app_role() = 'admin' AND t.warehouse_id = app_warehouse_id()))
    )
  )
  WITH CHECK (true);

CREATE POLICY "ticket_history_delete" ON public.ticket_history FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tickets t
      WHERE t.id = ticket_history.ticket_id
        AND (app_role() = 'super_admin' OR (app_role() = 'admin' AND t.warehouse_id = app_warehouse_id()))
    )
  );

-- Feedback
DROP POLICY IF EXISTS "ticket_feedback_select" ON public.ticket_feedback;
DROP POLICY IF EXISTS "ticket_feedback_insert" ON public.ticket_feedback;
DROP POLICY IF EXISTS "ticket_feedback_update" ON public.ticket_feedback;
DROP POLICY IF EXISTS "ticket_feedback_delete" ON public.ticket_feedback;

CREATE POLICY "ticket_feedback_select" ON public.ticket_feedback FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND customer_id = ANY (app_customer_ids()))
  );

CREATE POLICY "ticket_feedback_insert" ON public.ticket_feedback FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'customer' AND customer_id = ANY (app_customer_ids()))
  );

CREATE POLICY "ticket_feedback_update" ON public.ticket_feedback FOR UPDATE TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()))
  WITH CHECK (app_role() = 'super_admin');

CREATE POLICY "ticket_feedback_delete" ON public.ticket_feedback FOR DELETE TO authenticated
  USING (app_role() = 'super_admin');
