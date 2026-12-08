/*
  Allow authenticated users (including customers) to read
  basic engineer information from the profiles table.

  This is required so customer ticket pages can display the
  assigned engineer's name and designation.
*/

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view engineers" ON profiles;

CREATE POLICY "Authenticated users can view engineers"
ON profiles
FOR SELECT
TO authenticated
USING (role = 'engineer');