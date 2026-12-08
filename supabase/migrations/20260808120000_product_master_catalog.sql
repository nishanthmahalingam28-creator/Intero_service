/*
# Product master catalog

Creates a normalized product catalog for dropdown-based product selection.

Hierarchy:
Product category (product name)
        |
        +-- Brand
               |
               +-- Model

The products table is updated to reference the master catalog.
*/

-- =====================================================
-- Product categories (Product name)
-- =====================================================
CREATE TABLE IF NOT EXISTS public.product_categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT product_categories_name_unique UNIQUE (name)
);

-- =====================================================
-- Product brands
-- =====================================================
CREATE TABLE IF NOT EXISTS public.product_brands (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id uuid NOT NULL
        REFERENCES public.product_categories(id)
        ON DELETE CASCADE,
    name text NOT NULL,
    status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT product_brands_category_name_unique
        UNIQUE (category_id, name)
);

-- =====================================================
-- Product models
-- =====================================================
CREATE TABLE IF NOT EXISTS public.product_models (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id uuid NOT NULL
        REFERENCES public.product_brands(id)
        ON DELETE CASCADE,
    name text NOT NULL,
    status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT product_models_brand_name_unique
        UNIQUE (brand_id, name)
);

-- =====================================================
-- Indexes
-- =====================================================
CREATE INDEX IF NOT EXISTS product_brands_category_idx
    ON public.product_brands(category_id);

CREATE INDEX IF NOT EXISTS product_models_brand_idx
    ON public.product_models(brand_id);

-- =====================================================
-- Update products table
-- =====================================================
ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS category_id uuid
    REFERENCES public.product_categories(id),

ADD COLUMN IF NOT EXISTS brand_id uuid
    REFERENCES public.product_brands(id),

ADD COLUMN IF NOT EXISTS model_id uuid
    REFERENCES public.product_models(id);

CREATE INDEX IF NOT EXISTS products_category_idx
    ON public.products(category_id);

CREATE INDEX IF NOT EXISTS products_brand_idx
    ON public.products(brand_id);

CREATE INDEX IF NOT EXISTS products_model_idx
    ON public.products(model_id);

-- =====================================================
-- Migrate existing product data into master tables
-- =====================================================

-- Categories
INSERT INTO public.product_categories(name)
SELECT DISTINCT trim(product_name)
FROM public.products
WHERE product_name IS NOT NULL
  AND trim(product_name) <> ''
ON CONFLICT (name) DO NOTHING;

-- Brands
INSERT INTO public.product_brands(category_id, name)
SELECT DISTINCT
    c.id,
    trim(p.brand)
FROM public.products p
JOIN public.product_categories c
  ON c.name = trim(p.product_name)
WHERE p.brand IS NOT NULL
  AND trim(p.brand) <> ''
ON CONFLICT (category_id, name) DO NOTHING;

-- Models
INSERT INTO public.product_models(brand_id, name)
SELECT DISTINCT
    b.id,
    trim(p.model)
FROM public.products p
JOIN public.product_categories c
  ON c.name = trim(p.product_name)
JOIN public.product_brands b
  ON b.category_id = c.id
 AND b.name = trim(p.brand)
WHERE p.model IS NOT NULL
  AND trim(p.model) <> ''
ON CONFLICT (brand_id, name) DO NOTHING;

-- =====================================================
-- Populate foreign keys in products
-- =====================================================

UPDATE public.products p
SET category_id = c.id
FROM public.product_categories c
WHERE c.name = trim(p.product_name);

UPDATE public.products p
SET brand_id = b.id
FROM public.product_categories c
JOIN public.product_brands b
  ON b.category_id = c.id
WHERE c.name = trim(p.product_name)
  AND b.name = trim(p.brand);

UPDATE public.products p
SET model_id = m.id
FROM public.product_categories c
JOIN public.product_brands b
  ON b.category_id = c.id
JOIN public.product_models m
  ON m.brand_id = b.id
WHERE c.name = trim(p.product_name)
  AND b.name = trim(p.brand)
  AND m.name = trim(p.model);

-- =====================================================
-- Timestamp trigger
-- =====================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS product_categories_updated_at
ON public.product_categories;

CREATE TRIGGER product_categories_updated_at
BEFORE UPDATE ON public.product_categories
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS product_brands_updated_at
ON public.product_brands;

CREATE TRIGGER product_brands_updated_at
BEFORE UPDATE ON public.product_brands
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS product_models_updated_at
ON public.product_models;

CREATE TRIGGER product_models_updated_at
BEFORE UPDATE ON public.product_models
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();