/*
# Intero Service Management System - Core Schema

## Overview
Creates the full data model for the Intero service-management web app: staff
profiles, customers, their products, service tickets, ticket history, and
engineer transfer requests.

## Tables created
1. profiles — staff accounts (extends auth.users). Fields: id (FK auth.users),
   name, email, mobile, role (admin/engineer), designation, status
   (active/inactive), created_at.
2. customers — company customers. Fields: id (uuid PK), customer_code
   (human-readable CUST-####), customer_name, mobile, email, address,
   created_at.
3. products — products owned by customers. Fields: id (uuid PK), product_code
   (PROD-####), customer_id (FK customers), product_name, model, serial_number,
   warranty_period (months int), purchase_date (date), installation_date
   (date), created_at.
4. tickets — service tickets. Fields: id (uuid PK), ticket_code (TKT-####),
   customer_id (FK), product_id (FK), engineer_id (FK profiles, nullable until
   assigned), complaint, priority (low/medium/high), status
   (active/intermediate/waiting/completed/closed), created_date, updated_date,
   otp (text nullable), otp_verified (bool default false), assigned_at
   (timestamptz nullable).
5. ticket_history — append-only history per status change. Fields: id (uuid PK),
   ticket_id (FK), status, comments, image_urls (text[] ), updated_by (FK
   profiles), updated_date.
6. transfer_requests — engineer transfer requests. Fields: id (uuid PK),
   ticket_id (FK), from_engineer (FK profiles), to_engineer (FK profiles
   nullable), reason, status (pending/approved/rejected), request_date,
   decided_at (timestamptz nullable), decided_by (FK profiles nullable).

## Security
- RLS enabled on every table.
- All policies scoped TO authenticated (this app requires staff sign-in).
- All authenticated staff can read the shared business data (customers,
  products, tickets, history, transfer requests, profiles) because both admin
  and engineer roles need cross-visibility to do their jobs.
- Writes are permitted for any authenticated staff member; admin-vs-engineer
  role enforcement is handled in the application layer (role lives in
  profiles, not JWT claims).
- Separate SELECT/INSERT/UPDATE/DELETE policies per table (no FOR ALL).

## Notes
- Append-only ticket history: UPDATE/DELETE policies are intentionally absent
  on ticket_history so history rows cannot be overwritten or removed.
- Human-readable codes (customer_code, product_code, ticket_code) are
  generated client-side and stored; uniqueness enforced via unique indexes.
- updated_date on tickets is auto-maintained by a BEFORE UPDATE trigger.
*/

-- ============ profiles ============
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  mobile text,
  role text NOT NULL CHECK (role IN ('admin','engineer')),
  designation text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select" ON profiles;
CREATE POLICY "profiles_select" ON profiles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert" ON profiles;
CREATE POLICY "profiles_insert" ON profiles FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "profiles_update" ON profiles;
CREATE POLICY "UPDATE profiles" ON profiles;
CREATE POLICY "profiles_update" ON profiles FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

-- ============ customers ============
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code text UNIQUE NOT NULL,
  customer_name text NOT NULL,
  mobile text NOT NULL,
  email text,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "customers_select" ON customers;
CREATE POLICY "customers_select" ON customers FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "customers_insert" ON customers;
CREATE POLICY "customers_insert" ON customers FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "customers_update" ON customers;
CREATE POLICY "customers_update" ON customers FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "customers_delete" ON customers;
CREATE POLICY "customers_delete" ON customers FOR DELETE
  TO authenticated USING (true);

-- ============ products ============
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code text UNIQUE NOT NULL,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_name text NOT NULL,
  model text,
  serial_number text,
  warranty_period integer,
  purchase_date date,
  installation_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "products_select" ON products;
CREATE POLICY "products_select" ON products FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "products_insert" ON products;
CREATE POLICY "products_insert" ON products FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "products_update" ON products;
CREATE POLICY "products_update" ON products FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "products_delete" ON products;
CREATE POLICY "products_delete" ON products FOR DELETE
  TO authenticated USING (true);

CREATE INDEX IF NOT EXISTS products_customer_id_idx ON products(customer_id);

-- ============ tickets ============
CREATE TABLE IF NOT EXISTS tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text UNIQUE NOT NULL,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  engineer_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  complaint text NOT NULL,
  priority text NOT NULL DEFAULT 'low' CHECK (priority IN ('low','medium','high')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','intermediate','waiting','completed','closed')),
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now(),
  assigned_at timestamptz,
  otp text,
  otp_verified boolean NOT NULL DEFAULT false,
  completion_date timestamptz
);
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tickets_select" ON tickets;
CREATE POLICY "tickets_select" ON tickets FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "tickets_insert" ON tickets;
CREATE POLICY "tickets_insert" ON tickets FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "tickets_update" ON tickets;
CREATE POLICY "tickets_update" ON tickets FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "tickets_delete" ON tickets;
CREATE POLICY "tickets_delete" ON tickets FOR DELETE
  TO authenticated USING (true);

CREATE INDEX IF NOT EXISTS tickets_status_idx ON tickets(status);
CREATE INDEX IF NOT EXISTS tickets_engineer_id_idx ON tickets(engineer_id);
CREATE INDEX IF NOT EXISTS tickets_customer_id_idx ON tickets(customer_id);

-- ============ ticket_history (append-only) ============
CREATE TABLE IF NOT EXISTS ticket_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  status text,
  comments text,
  image_urls text[] NOT NULL DEFAULT '{}',
  updated_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  updated_date timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ticket_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ticket_history_select" ON ticket_history;
CREATE POLICY "ticket_history_select" ON ticket_history FOR SELECT
  TO authenticated USING (true);

-- Only INSERT allowed; no update/delete => append-only history.
DROP POLICY IF EXISTS "ticket_history_insert" ON ticket_history;
CREATE POLICY "ticket_history_insert" ON ticket_history FOR INSERT
  TO authenticated WITH CHECK (true);

CREATE INDEX IF NOT EXISTS ticket_history_ticket_id_idx ON ticket_history(ticket_id);

-- ============ transfer_requests ============
CREATE TABLE IF NOT EXISTS transfer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  from_engineer uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  to_engineer uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  request_date timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid REFERENCES profiles(id) ON DELETE SET NULL
);
ALTER TABLE transfer_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "transfer_requests_select" ON transfer_requests;
CREATE POLICY "transfer_requests_select" ON transfer_requests FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "transfer_requests_insert" ON transfer_requests;
CREATE POLICY "transfer_requests_insert" ON transfer_requests FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "transfer_requests_update" ON transfer_requests;
CREATE POLICY "transfer_requests_update" ON transfer_requests FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS transfer_requests_ticket_id_idx ON transfer_requests(ticket_id);
CREATE INDEX IF NOT EXISTS transfer_requests_status_idx ON transfer_requests(status);

-- ============ updated_date auto-maintenance trigger ============
CREATE OR REPLACE FUNCTION touch_ticket_updated_date()
RETURNS trigger AS $$
BEGIN
  NEW.updated_date := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tickets_touch_updated_date ON tickets;
CREATE TRIGGER tickets_touch_updated_date
BEFORE UPDATE ON tickets
FOR EACH ROW EXECUTE FUNCTION touch_ticket_updated_date();
