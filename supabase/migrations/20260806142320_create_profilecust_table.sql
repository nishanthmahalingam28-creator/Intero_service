/*
# Create profilecust table — customer auth profiles (separate from staff profiles)

## Why
Previously, customer self-registration inserted a row into `profiles` (the staff
table) and overwrote/linked rows in `customers` (the business master-data table
maintained by Service Admins). This was incorrect:

- `profiles` must contain ONLY staff (super_admin / admin / engineer).
- `customers` must never be modified during customer account creation.

This migration introduces a dedicated `profilecust` table that stores ONLY
customer auth accounts, leaving `profiles` and `customers` untouched.

## New table: profilecust
- id              uuid PRIMARY KEY (DEFAULT gen_random_uuid)
- auth_user_id    uuid (links to auth.users; nullable to be safe)
- customer_id     uuid NULLABLE (optional link to one customers row)
- customer_name   text NOT NULL (the name the customer provides at registration)
- username        text UNIQUE NOT NULL (globally unique across the whole app)
- email           text UNIQUE NOT NULL (used for signin)
- mobile          text NOT NULL (must already exist in `customers` before signup)
- status          text NOT NULL DEFAULT 'active' CHECK (active/inactive)
- created_at      timestamptz DEFAULT now()
- updated_at      timestamptz DEFAULT now()

Indexes: username (unique), mobile, auth_user_id.

## Security
- RLS enabled on profilecust.
- 4 separate policies (SELECT/INSERT/UPDATE/DELETE) scoped TO authenticated.
  The frontend uses the anon-key client, so an authenticated customer session
  is required to read/write their own profilecust row. SELECT is open to all
  authenticated users because staff dashboards need to look up customer
  accounts; INSERT/UPDATE/DELETE are owner-scoped via auth_user_id = auth.uid().

## Notes
- `customers.auth_user_id` is left in place (not dropped) to avoid data loss for
  any existing rows, but new customer registration will NO LONGER write to it.
- Username uniqueness is enforced both by a UNIQUE constraint here and by the
  create-user edge function, which checks both `profiles.username` and
  `profilecust.username` before creating an account.
- This migration is idempotent (IF NOT EXISTS / DROP POLICY IF EXISTS).
*/

CREATE TABLE IF NOT EXISTS profilecust (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid,
  customer_id uuid,
  customer_name text NOT NULL,
  username text UNIQUE NOT NULL,
  email text UNIQUE NOT NULL,
  mobile text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profilecust ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS profilecust_auth_user_id_idx ON profilecust(auth_user_id);
CREATE INDEX IF NOT EXISTS profilecust_mobile_idx ON profilecust(mobile);

DROP POLICY IF EXISTS "profilecust_select" ON profilecust;
CREATE POLICY "profilecust_select" ON profilecust FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "profilecust_insert" ON profilecust;
CREATE POLICY "profilecust_insert" ON profilecust FOR INSERT
  TO authenticated WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "profilecust_update" ON profilecust;
CREATE POLICY "profilecust_update" ON profilecust FOR UPDATE
  TO authenticated USING (auth_user_id = auth.uid()) WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "profilecust_delete" ON profilecust;
CREATE POLICY "profilecust_delete" ON profilecust FOR DELETE
  TO authenticated USING (auth_user_id = auth.uid());
