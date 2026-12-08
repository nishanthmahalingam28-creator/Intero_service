/*
# Ticket images storage bucket

## Overview
Creates a public storage bucket `ticket-images` for service-ticket photo
uploads, with policies that let any authenticated staff member upload and let
 anyone read (public bucket => images render in the browser without tokens).

## Changes
- Create bucket `ticket-images` (public).
- INSERT policy: authenticated users can upload objects.
- SELECT: public bucket, reads allowed by default; explicit policy added for clarity.
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('ticket-images', 'ticket-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "ticket_images_upload" ON storage.objects;
CREATE POLICY "ticket_images_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ticket-images');

DROP POLICY IF EXISTS "ticket_images_read" ON storage.objects;
CREATE POLICY "ticket_images_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'ticket-images');

DROP POLICY IF EXISTS "ticket_images_delete" ON storage.objects;
CREATE POLICY "ticket_images_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'ticket-images');
