-- ═══════════════════════════════════════════════════════════════
-- Admin Seed Script
-- Creates admin user (bonibridge@gmail.com / bonibridge) if not exists
-- Run this in the Supabase SQL Editor, or run: node scripts/seed-admin.mjs
-- ═══════════════════════════════════════════════════════════════

-- Enable pgcrypto for password hashing
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ═══════════════════════════════════════════════════════════════
-- Create admin user in auth.users (idempotent)
-- ═══════════════════════════════════════════════════════════════
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at, confirmation_token,
  email_change, email_change_token_new, recovery_token
)
SELECT
  gen_random_uuid(),
  '00000000-0000-0000-0000-000000000000',
  'bonibridge@gmail.com',
  crypt('bonibridge', gen_salt('bf')),
  now(),
  jsonb_build_object('full_name', 'Boni Bridge', 'role', 'admin'),
  now(), now(), '', '', '', ''
WHERE NOT EXISTS (
  SELECT 1 FROM auth.users WHERE email = 'bonibridge@gmail.com'
);

-- ═══════════════════════════════════════════════════════════════
-- Verify the admin was created
-- ═══════════════════════════════════════════════════════════════
DO $$
DECLARE
  admin_exists BOOLEAN;
  profile_exists BOOLEAN;
BEGIN
  SELECT EXISTS(SELECT 1 FROM auth.users WHERE email = 'bonibridge@gmail.com')
    INTO admin_exists;
  SELECT EXISTS(SELECT 1 FROM profiles WHERE email = 'bonibridge@gmail.com')
    INTO profile_exists;

  IF admin_exists AND profile_exists THEN
    RAISE NOTICE '✅ Admin user already exists and is ready: bonibridge@gmail.com';
  ELSIF admin_exists THEN
    RAISE NOTICE '✅ Admin auth user created. Profile will be created by trigger.';
  ELSE
    RAISE NOTICE '❌ Failed to create admin user.';
  END IF;

  RAISE NOTICE '────────────────────────────────────────────';
  RAISE NOTICE 'Email:    bonibridge@gmail.com';
  RAISE NOTICE 'Password: bonibridge';
  RAISE NOTICE 'Role:     admin';
  RAISE NOTICE '────────────────────────────────────────────';
END;
$$;
