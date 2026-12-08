# Intero Service Management System

## Step 1: Create environment variables

Create a file named `.env` in the project root folder and add the following:

```env
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
```

## Step 2: Connect Supabase and deploy

### Install and connect Supabase CLI

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_ID
supabase db push
```

This will apply all database migrations and create the required tables, functions, and policies.

### Deploy Supabase Edge Functions

```bash
supabase functions deploy
```

## Step 3: Seed the product catalog (required)

After completing the database migrations and deploying the functions, run the following SQL in the Supabase SQL Editor.

### Insert product categories

```sql
INSERT INTO public.product_categories (name)
VALUES
('Sealer'),
('Vacuum Machine'),
('Pouch Packing Machine'),
('Shrink Wrapping Machine'),
('Labeling Machine')
ON CONFLICT (name) DO NOTHING;
```

### Insert product brands

```sql
INSERT INTO public.product_brands (category_id, name)
SELECT c.id, b.name
FROM (
  VALUES
    ('Sealer', 'Intero'),
    ('Sealer', 'Bosch'),
    ('Sealer', 'Panasonic'),

    ('Vacuum Machine', 'Intero'),
    ('Vacuum Machine', 'Multivac'),
    ('Vacuum Machine', 'Henkelman'),

    ('Pouch Packing Machine', 'Intero'),
    ('Pouch Packing Machine', 'Nichrome'),

    ('Shrink Wrapping Machine', 'Intero'),
    ('Shrink Wrapping Machine', 'Packwell'),

    ('Labeling Machine', 'Intero'),
    ('Labeling Machine', 'Brother')
) AS b(category_name, name)
JOIN public.product_categories c
ON c.name = b.category_name
ON CONFLICT (category_id, name) DO NOTHING;
```

### Insert product models

```sql
INSERT INTO public.product_models (brand_id, name)
SELECT b.id, m.model_name
FROM (
  VALUES
    ('Sealer', 'Intero', 'SE101'),
    ('Sealer', 'Intero', 'SE102'),
    ('Sealer', 'Intero', 'SE201'),
    ('Sealer', 'Bosch', 'BS100'),
    ('Sealer', 'Panasonic', 'PN200'),

    ('Vacuum Machine', 'Intero', 'VM100'),
    ('Vacuum Machine', 'Intero', 'VM200'),
    ('Vacuum Machine', 'Multivac', 'MV300'),
    ('Vacuum Machine', 'Henkelman', 'HK450'),

    ('Pouch Packing Machine', 'Intero', 'PP100'),
    ('Pouch Packing Machine', 'Intero', 'PP200'),
    ('Pouch Packing Machine', 'Nichrome', 'NC150'),

    ('Shrink Wrapping Machine', 'Intero', 'SW100'),
    ('Shrink Wrapping Machine', 'Packwell', 'PW220'),

    ('Labeling Machine', 'Intero', 'LM100'),
    ('Labeling Machine', 'Brother', 'BR500')
) AS m(category_name, brand_name, model_name)
JOIN public.product_categories c
ON c.name = m.category_name
JOIN public.product_brands b
ON b.category_id = c.id
AND b.name = m.brand_name
ON CONFLICT (brand_id, name) DO NOTHING;
```

### Verify the seeded data

```sql
SELECT
  c.name AS product_name,
  b.name AS brand,
  m.name AS model
FROM public.product_categories c
JOIN public.product_brands b
  ON b.category_id = c.id
JOIN public.product_models m
  ON m.brand_id = b.id
ORDER BY c.name, b.name, m.name;
```

## Product catalog included

The application ships with a reusable product catalog containing:

* **5 product categories**
* **12 brands**
* **17 models**

These values populate the product name, brand, and model dropdowns in the customer registration and product management screens. Any new product name, brand, or model entered through the application will automatically be stored in the catalog and become available in future dropdown selections.

## Notes

* Run the product catalog SQL **only after** `supabase db push` completes successfully.
* The SQL uses `ON CONFLICT DO NOTHING`, so it can be executed multiple times safely.
* The product catalog is shared across all warehouses in the system.
