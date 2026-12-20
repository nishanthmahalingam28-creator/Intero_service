CREATE TABLE IF NOT EXISTS public.zone_options (
  value text PRIMARY KEY,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS zone_options_label_lower_unique
  ON public.zone_options (lower(trim(label)));

INSERT INTO public.zone_options (value, label)
VALUES
  ('zone1', 'Zone 1'),
  ('zone2', 'Zone 2'),
  ('zone3', 'Zone 3'),
  ('zone4', 'Zone 4'),
  ('zone5', 'Zone 5')
ON CONFLICT (value) DO NOTHING;

ALTER TABLE public.zone_options ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "zone_options_select" ON public.zone_options;
CREATE POLICY "zone_options_select"
  ON public.zone_options
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "zone_options_insert" ON public.zone_options;
CREATE POLICY "zone_options_insert"
  ON public.zone_options
  FOR INSERT
  TO authenticated
  WITH CHECK (public.app_role() IN ('admin', 'super_admin'));

GRANT SELECT, INSERT ON public.zone_options TO authenticated;