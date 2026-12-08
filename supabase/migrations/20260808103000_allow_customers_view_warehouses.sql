-- Allow authenticated users (including customers) to read warehouse names

ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers can view warehouses" ON warehouses;

CREATE POLICY "Customers can view warehouses"
ON warehouses
FOR SELECT
TO authenticated
USING (true);