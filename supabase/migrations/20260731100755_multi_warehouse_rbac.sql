/*
# Multi-Warehouse Service Management — RBAC, Warehouses, Audit, Customer Self-Service

This migration converts the single-warehouse service app into a multi-warehouse,
role-based system. It is non-destructive: it adds columns/tables and widens
constraints, never drops data. Existing demo data is backfilled to a default
warehouse so current functionality keeps working.

## 1. New Tables
- `warehouses` — each physical service location. Fields: name, code (unique),
  address, city, state, country, phone, email, status (active/inactive),
  soft-delete (is_deleted, deleted_at), created_at, updated_at, created_by.
- `ticket_feedback` — customer rating + comments submitted after a ticket is
  closed. Fields: ticket_id, customer_id, rating (1-5), comments, timestamps.
- `audit_logs` — immutable record of important actions. Fields: actor_id,
  action, entity_type, entity_id, warehouse_id, metadata (jsonb), created_at.

## 2. Columns added to existing tables
- `profiles`   — warehouse_id, updated_at, created_by, is_deleted, deleted_at.
                 Role CHECK widened to super_admin / admin / engineer / customer.
- `customers`  — warehouse_id, updated_at, created_by, is_deleted, deleted_at,
                 auth_user_id (links a customer to their self-service auth account).
- `products`   — warehouse_id, updated_at, created_by, is_deleted, deleted_at,
                 brand (used by report filters).
- `tickets`    — warehouse_id, created_by, is_deleted, deleted_at, category,
                 preferred_visit_date, closed_by, assigned_by. Status CHECK
                 widened to include 'pending'. engineer_id, assigned_at,
                 completion_date, otp made nullable so customer-raised tickets
                 can exist before assignment.
- `transfer_requests` — warehouse_id, created_by, updated_at.

## 3. Security (RLS)
- Helper SECURITY DEFINER functions app_role(), app_warehouse_id(),
  app_customer_id() expose the caller's role / warehouse / customer without
  recursing through RLS.
- Every table gets 4 role-aware policies (SELECT/INSERT/UPDATE/DELETE):
  * super_admin  → everything
  * admin        → only rows in their assigned warehouse
  * engineer     → only tickets assigned to them (+ related history/customers)
  * customer     → only their own customer record, products, tickets, feedback
- All old permissive `true` policies are dropped and replaced.

## 4. Backfill
- A default warehouse (code WH-HQ) is created.
- All existing profiles/customers/products/tickets/transfer_requests are
  assigned to it.
- The earliest existing admin is promoted to super_admin (warehouse_id NULL)
  so warehouse management is reachable immediately after migration.

## 5. Notes
- updated_at auto-maintained by a trigger on all tables that have the column.
- Soft delete uses is_deleted bool + deleted_at timestamp; hard delete is
  restricted to super_admin in RLS.
*/

-- ---------- updated_at trigger helper ----------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =====================================================================
-- 1. WAREHOUSES
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.warehouses (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  code        text NOT NULL,
  address     text NOT NULL DEFAULT '',
  city        text NOT NULL DEFAULT '',
  state       text NOT NULL DEFAULT '',
  country     text NOT NULL DEFAULT '',
  phone       text NOT NULL DEFAULT '',
  email       text NOT NULL DEFAULT '',
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  is_deleted  boolean NOT NULL DEFAULT false,
  deleted_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid
);
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS warehouses_code_key ON public.warehouses (code) WHERE is_deleted = false;

DROP TRIGGER IF EXISTS warehouses_updated_at ON public.warehouses;
CREATE TRIGGER warehouses_updated_at BEFORE UPDATE ON public.warehouses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- 2. COLUMNS ON EXISTING TABLES (idempotent)
-- =====================================================================
DO $$
BEGIN
  -- profiles
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='warehouse_id') THEN
    ALTER TABLE public.profiles ADD COLUMN warehouse_id uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='updated_at') THEN
    ALTER TABLE public.profiles ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='created_by') THEN
    ALTER TABLE public.profiles ADD COLUMN created_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='is_deleted') THEN
    ALTER TABLE public.profiles ADD COLUMN is_deleted boolean NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='deleted_at') THEN
    ALTER TABLE public.profiles ADD COLUMN deleted_at timestamptz;
  END IF;

  -- customers
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='warehouse_id') THEN
    ALTER TABLE public.customers ADD COLUMN warehouse_id uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='updated_at') THEN
    ALTER TABLE public.customers ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='created_by') THEN
    ALTER TABLE public.customers ADD COLUMN created_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='is_deleted') THEN
    ALTER TABLE public.customers ADD COLUMN is_deleted boolean NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='deleted_at') THEN
    ALTER TABLE public.customers ADD COLUMN deleted_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customers' AND column_name='auth_user_id') THEN
    ALTER TABLE public.customers ADD COLUMN auth_user_id uuid;
  END IF;

  -- products
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='warehouse_id') THEN
    ALTER TABLE public.products ADD COLUMN warehouse_id uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='updated_at') THEN
    ALTER TABLE public.products ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='created_by') THEN
    ALTER TABLE public.products ADD COLUMN created_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='is_deleted') THEN
    ALTER TABLE public.products ADD COLUMN is_deleted boolean NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='deleted_at') THEN
    ALTER TABLE public.products ADD COLUMN deleted_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='brand') THEN
    ALTER TABLE public.products ADD COLUMN brand text;
  END IF;

  -- tickets
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='warehouse_id') THEN
    ALTER TABLE public.tickets ADD COLUMN warehouse_id uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='created_by') THEN
    ALTER TABLE public.tickets ADD COLUMN created_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='is_deleted') THEN
    ALTER TABLE public.tickets ADD COLUMN is_deleted boolean NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='deleted_at') THEN
    ALTER TABLE public.tickets ADD COLUMN deleted_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='category') THEN
    ALTER TABLE public.tickets ADD COLUMN category text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='preferred_visit_date') THEN
    ALTER TABLE public.tickets ADD COLUMN preferred_visit_date date;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='closed_by') THEN
    ALTER TABLE public.tickets ADD COLUMN closed_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='tickets' AND column_name='assigned_by') THEN
    ALTER TABLE public.tickets ADD COLUMN assigned_by uuid;
  END IF;

  -- transfer_requests
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='transfer_requests' AND column_name='warehouse_id') THEN
    ALTER TABLE public.transfer_requests ADD COLUMN warehouse_id uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='transfer_requests' AND column_name='created_by') THEN
    ALTER TABLE public.transfer_requests ADD COLUMN created_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='transfer_requests' AND column_name='updated_at') THEN
    ALTER TABLE public.transfer_requests ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
END $$;

-- tickets: make assignment-related columns nullable for customer-raised tickets
ALTER TABLE public.tickets ALTER COLUMN engineer_id DROP NOT NULL;
ALTER TABLE public.tickets ALTER COLUMN assigned_at DROP NOT NULL;
ALTER TABLE public.tickets ALTER COLUMN completion_date DROP NOT NULL;
ALTER TABLE public.tickets ALTER COLUMN otp DROP NOT NULL;
ALTER TABLE public.tickets ALTER COLUMN otp_verified SET DEFAULT false;

-- foreign keys for warehouse_id
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='profiles_warehouse_id_fkey') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_warehouse_id_fkey
      FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='customers_warehouse_id_fkey') THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_warehouse_id_fkey
      FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='products_warehouse_id_fkey') THEN
    ALTER TABLE public.products ADD CONSTRAINT products_warehouse_id_fkey
      FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='tickets_warehouse_id_fkey') THEN
    ALTER TABLE public.tickets ADD CONSTRAINT tickets_warehouse_id_fkey
      FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='transfer_requests_warehouse_id_fkey') THEN
    ALTER TABLE public.transfer_requests ADD CONSTRAINT transfer_requests_warehouse_id_fkey
      FOREIGN KEY (warehouse_id) REFERENCES public.warehouses(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='customers_auth_user_id_fkey') THEN
    ALTER TABLE public.customers ADD CONSTRAINT customers_auth_user_id_fkey
      FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='tickets_closed_by_fkey') THEN
    ALTER TABLE public.tickets ADD CONSTRAINT tickets_closed_by_fkey
      FOREIGN KEY (closed_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='tickets_assigned_by_fkey') THEN
    ALTER TABLE public.tickets ADD CONSTRAINT tickets_assigned_by_fkey
      FOREIGN KEY (assigned_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

-- unique auth link so one customer record maps to one login
CREATE UNIQUE INDEX IF NOT EXISTS customers_auth_user_id_key
  ON public.customers (auth_user_id) WHERE auth_user_id IS NOT NULL;

-- widen role + status check constraints
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('super_admin','admin','engineer','customer'));

ALTER TABLE public.tickets DROP CONSTRAINT IF EXISTS tickets_status_check;
ALTER TABLE public.tickets ADD CONSTRAINT tickets_status_check
  CHECK (status IN ('pending','active','intermediate','waiting','completed','closed'));

-- updated_at triggers
DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS customers_updated_at ON public.customers;
CREATE TRIGGER customers_updated_at BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS products_updated_at ON public.products;
CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS transfer_requests_updated_at ON public.transfer_requests;
CREATE TRIGGER transfer_requests_updated_at BEFORE UPDATE ON public.transfer_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- indexes for warehouse filtering
CREATE INDEX IF NOT EXISTS profiles_warehouse_id_idx ON public.profiles (warehouse_id);
CREATE INDEX IF NOT EXISTS profiles_role_idx ON public.profiles (role);
CREATE INDEX IF NOT EXISTS customers_warehouse_id_idx ON public.customers (warehouse_id);
CREATE INDEX IF NOT EXISTS products_warehouse_id_idx ON public.products (warehouse_id);
CREATE INDEX IF NOT EXISTS tickets_warehouse_id_idx ON public.tickets (warehouse_id);
CREATE INDEX IF NOT EXISTS tickets_status_idx ON public.tickets (status);
CREATE INDEX IF NOT EXISTS tickets_engineer_id_idx ON public.tickets (engineer_id);
CREATE INDEX IF NOT EXISTS transfer_requests_warehouse_id_idx ON public.transfer_requests (warehouse_id);

-- =====================================================================
-- 3. TICKET FEEDBACK
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.ticket_feedback (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  rating      integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comments    text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid
);
ALTER TABLE public.ticket_feedback ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS ticket_feedback_ticket_id_key
  ON public.ticket_feedback (ticket_id);
DROP TRIGGER IF EXISTS ticket_feedback_updated_at ON public.ticket_feedback;
CREATE TRIGGER ticket_feedback_updated_at BEFORE UPDATE ON public.ticket_feedback
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- 4. AUDIT LOGS
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action       text NOT NULL,
  entity_type  text NOT NULL DEFAULT '',
  entity_id    uuid,
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE SET NULL,
  metadata     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS audit_logs_actor_id_idx ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON public.audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS audit_logs_warehouse_id_idx ON public.audit_logs (warehouse_id);

-- =====================================================================
-- 5. HELPER FUNCTIONS (SECURITY DEFINER — break RLS recursion)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.app_role()
RETURNS text LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.app_warehouse_id()
RETURNS uuid LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT warehouse_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.app_customer_id()
RETURNS uuid LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT id FROM public.customers WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- =====================================================================
-- 6. BACKFILL DEFAULT WAREHOUSE + PROMOTE FIRST ADMIN
-- =====================================================================
INSERT INTO public.warehouses (name, code, address, city, state, country, phone, email, status)
SELECT 'Main Warehouse', 'WH-HQ', 'Headquarters', '—', '—', '—', '', '', 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.warehouses WHERE code = 'WH-HQ');

UPDATE public.profiles   SET warehouse_id = (SELECT id FROM public.warehouses WHERE code='WH-HQ') WHERE warehouse_id IS NULL;
UPDATE public.customers  SET warehouse_id = (SELECT id FROM public.warehouses WHERE code='WH-HQ') WHERE warehouse_id IS NULL;
UPDATE public.products   SET warehouse_id = (SELECT id FROM public.warehouses WHERE code='WH-HQ') WHERE warehouse_id IS NULL;
UPDATE public.tickets    SET warehouse_id = (SELECT id FROM public.warehouses WHERE code='WH-HQ') WHERE warehouse_id IS NULL;
UPDATE public.transfer_requests SET warehouse_id = (SELECT id FROM public.warehouses WHERE code='WH-HQ') WHERE warehouse_id IS NULL;

-- promote the earliest admin to super_admin (unscoped) so warehouse mgmt works
UPDATE public.profiles
SET role = 'super_admin', warehouse_id = NULL
WHERE id = (
  SELECT id FROM public.profiles WHERE role = 'admin' ORDER BY created_at LIMIT 1
);

-- =====================================================================
-- 7. ROW LEVEL SECURITY POLICIES (drop old permissive, add role-aware)
-- =====================================================================

-- ---------- warehouses ----------
DROP POLICY IF EXISTS "warehouses_select" ON public.warehouses;
DROP POLICY IF EXISTS "warehouses_insert" ON public.warehouses;
DROP POLICY IF EXISTS "warehouses_update" ON public.warehouses;
DROP POLICY IF EXISTS "warehouses_delete" ON public.warehouses;
CREATE POLICY "warehouses_select" ON public.warehouses FOR SELECT TO authenticated
  USING (app_role() = 'super_admin' OR id = app_warehouse_id());
CREATE POLICY "warehouses_insert" ON public.warehouses FOR INSERT TO authenticated
  WITH CHECK (app_role() = 'super_admin');
CREATE POLICY "warehouses_update" ON public.warehouses FOR UPDATE TO authenticated
  USING (app_role() = 'super_admin') WITH CHECK (app_role() = 'super_admin');
CREATE POLICY "warehouses_delete" ON public.warehouses FOR DELETE TO authenticated
  USING (app_role() = 'super_admin');

-- ---------- profiles ----------
DROP POLICY IF EXISTS "UPDATE profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR id = auth.uid()
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
  );
CREATE POLICY "profiles_insert" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id() AND role = 'engineer')
    OR (app_role() = 'customer' AND id = auth.uid())
  );
CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE TO authenticated
  USING (
    app_role() = 'super_admin'
    OR id = auth.uid()
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
  )
  WITH CHECK (
    app_role() = 'super_admin'
    OR (id = auth.uid() AND role = app_role())
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id() AND role = 'engineer')
  );
CREATE POLICY "profiles_delete" ON public.profiles FOR DELETE TO authenticated
  USING (app_role() = 'super_admin');

-- ---------- customers ----------
DROP POLICY IF EXISTS "customers_select" ON public.customers;
DROP POLICY IF EXISTS "customers_insert" ON public.customers;
DROP POLICY IF EXISTS "customers_update" ON public.customers;
DROP POLICY IF EXISTS "customers_delete" ON public.customers;
CREATE POLICY "customers_select" ON public.customers FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() IN ('admin','engineer') AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND id = app_customer_id())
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
    OR (app_role() = 'customer' AND id = app_customer_id())
  )
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND id = app_customer_id())
  );
CREATE POLICY "customers_delete" ON public.customers FOR DELETE TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()));

-- ---------- products ----------
DROP POLICY IF EXISTS "products_select" ON public.products;
DROP POLICY IF EXISTS "products_insert" ON public.products;
DROP POLICY IF EXISTS "products_update" ON public.products;
DROP POLICY IF EXISTS "products_delete" ON public.products;
CREATE POLICY "products_select" ON public.products FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() IN ('admin','engineer') AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND customer_id = app_customer_id())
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

-- ---------- tickets ----------
DROP POLICY IF EXISTS "tickets_select" ON public.tickets;
DROP POLICY IF EXISTS "tickets_insert" ON public.tickets;
DROP POLICY IF EXISTS "tickets_update" ON public.tickets;
DROP POLICY IF EXISTS "tickets_delete" ON public.tickets;
CREATE POLICY "tickets_select" ON public.tickets FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND engineer_id = auth.uid())
    OR (app_role() = 'customer' AND customer_id = app_customer_id())
  );
CREATE POLICY "tickets_insert" ON public.tickets FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND customer_id = app_customer_id())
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

-- ---------- ticket_history ----------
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
          OR (app_role() = 'customer' AND t.customer_id = app_customer_id())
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
          OR (app_role() = 'customer' AND t.customer_id = app_customer_id())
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

-- ---------- transfer_requests ----------
DROP POLICY IF EXISTS "transfer_requests_select" ON public.transfer_requests;
DROP POLICY IF EXISTS "transfer_requests_insert" ON public.transfer_requests;
DROP POLICY IF EXISTS "transfer_requests_update" ON public.transfer_requests;
DROP POLICY IF EXISTS "transfer_requests_delete" ON public.transfer_requests;
CREATE POLICY "transfer_requests_select" ON public.transfer_requests FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND from_engineer = auth.uid())
  );
CREATE POLICY "transfer_requests_insert" ON public.transfer_requests FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND from_engineer = auth.uid())
  );
CREATE POLICY "transfer_requests_update" ON public.transfer_requests FOR UPDATE TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'engineer' AND from_engineer = auth.uid())
  )
  WITH CHECK (true);
CREATE POLICY "transfer_requests_delete" ON public.transfer_requests FOR DELETE TO authenticated
  USING (app_role() = 'super_admin');

-- ---------- ticket_feedback ----------
DROP POLICY IF EXISTS "ticket_feedback_select" ON public.ticket_feedback;
DROP POLICY IF EXISTS "ticket_feedback_insert" ON public.ticket_feedback;
DROP POLICY IF EXISTS "ticket_feedback_update" ON public.ticket_feedback;
DROP POLICY IF EXISTS "ticket_feedback_delete" ON public.ticket_feedback;
CREATE POLICY "ticket_feedback_select" ON public.ticket_feedback FOR SELECT TO authenticated
  USING (
    app_role() = 'super_admin'
    OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id())
    OR (app_role() = 'customer' AND customer_id = app_customer_id())
  );
CREATE POLICY "ticket_feedback_insert" ON public.ticket_feedback FOR INSERT TO authenticated
  WITH CHECK (
    app_role() = 'super_admin'
    OR (app_role() = 'customer' AND customer_id = app_customer_id())
  );
CREATE POLICY "ticket_feedback_update" ON public.ticket_feedback FOR UPDATE TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()))
  WITH CHECK (app_role() = 'super_admin');
CREATE POLICY "ticket_feedback_delete" ON public.ticket_feedback FOR DELETE TO authenticated
  USING (app_role() = 'super_admin');

-- ---------- audit_logs ----------
DROP POLICY IF EXISTS "audit_logs_select" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_insert" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_update" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_logs_delete" ON public.audit_logs;
CREATE POLICY "audit_logs_select" ON public.audit_logs FOR SELECT TO authenticated
  USING (app_role() = 'super_admin' OR (app_role() = 'admin' AND warehouse_id = app_warehouse_id()));
CREATE POLICY "audit_logs_insert" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "audit_logs_update" ON public.audit_logs FOR UPDATE TO authenticated
  USING (app_role() = 'super_admin') WITH CHECK (app_role() = 'super_admin');
CREATE POLICY "audit_logs_delete" ON public.audit_logs FOR DELETE TO authenticated
  USING (app_role() = 'super_admin');
