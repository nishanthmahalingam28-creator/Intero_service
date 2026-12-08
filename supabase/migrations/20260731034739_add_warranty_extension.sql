/*
# Warranty extension tracking on products

1. Background
   Warranty is calculated from the installation date (installation_date +
   warranty_period months). When the warranty period is over and needs to be
   extended, we need to record the extension separately so the original
   warranty period is preserved and the new end date can be computed.

2. New columns on `products` (all nullable, no data loss)
   - `warranty_extended_at` (timestamptz) — when the extension was applied.
   - `warranty_extended_months` (integer) — extra months added beyond the
     original warranty_period.
   - `warranty_extended_reason` (text) — optional reason / note for the extension.

   Warranty end date is computed in the app as:
     installation_date + (warranty_period + warranty_extended_months) months.
   When warranty_extended_months is null, it is treated as 0.

3. Indexes
   - `products_purchase_date_idx` and `products_installation_date_idx` to
     support the new customer filters by purchase / installation date.

4. Security
   No new tables. Existing UPDATE policy on products already allows any
   authenticated staff member to update product rows, which covers editing
   product details and recording warranty extensions. No policy changes.
*/

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS warranty_extended_at timestamptz,
  ADD COLUMN IF NOT EXISTS warranty_extended_months integer,
  ADD COLUMN IF NOT EXISTS warranty_extended_reason text;

CREATE INDEX IF NOT EXISTS products_purchase_date_idx ON products(purchase_date);
CREATE INDEX IF NOT EXISTS products_installation_date_idx ON products(installation_date);
