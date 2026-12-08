/*
# Add username column to profiles

## Summary
Switches authentication from email-based login to username-based login.
Supabase Auth requires an email field internally, so we'll synthesize
a deterministic email from the username (e.g. "john" → "john@intero.local")
in the edge function. The profiles table gets a new `username` column
that is unique and not null, used for sign-in display and lookup.

## Changes
1. Add `username` column to `profiles` (text, NOT NULL, UNIQUE).
2. Backfill existing rows with a username derived from their email
   (the part before the @ symbol).
3. Make `profiles.email` nullable since the synthesized email is a
   placeholder, not a real contact address.
4. Add an index on `username` for fast lookups during sign-in.
*/

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'username'
  ) THEN
    ALTER TABLE profiles ADD COLUMN username text;
  END IF;
END $$;

UPDATE profiles
SET username = split_part(email, '@', 1)
WHERE username IS NULL;

ALTER TABLE profiles ALTER COLUMN username SET NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'profiles_username_unique_idx'
  ) THEN
    CREATE UNIQUE INDEX profiles_username_unique_idx ON profiles (username);
  END IF;
END $$;

ALTER TABLE profiles ALTER COLUMN email DROP NOT NULL;
