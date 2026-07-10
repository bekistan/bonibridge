-- ═══════════════════════════════════════════════════════════════
-- Seed Data for Sales Pro
-- Run this in the Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ═══════════════════════════════════════════════════════════════
-- Step 1: Create test auth users
-- (Profiles are auto-created via the on_auth_user_created trigger)
-- ═══════════════════════════════════════════════════════════════

-- Admin / Restaurant Owner: bonibridge@gmail.com / bonibridge
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at, confirmation_token,
  email_change, email_change_token_new, recovery_token
)
SELECT
  gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
  'bonibridge@gmail.com',
  crypt('bonibridge', gen_salt('bf')),
  now(),
  jsonb_build_object('full_name', 'Boni Bridge', 'role', 'admin'),
  now(), now(), '', '', '', ''
WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'bonibridge@gmail.com');

-- Sales person 1: alice@salespro.com / Sales123!
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at, confirmation_token,
  email_change, email_change_token_new, recovery_token
)
SELECT
  gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
  'alice@salespro.com',
  crypt('Sales123!', gen_salt('bf')),
  now(),
  jsonb_build_object('full_name', 'Alice Johnson', 'role', 'sales-man'),
  now(), now(), '', '', '', ''
WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'alice@salespro.com');

-- Sales person 2: bob@salespro.com / Sales123!
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at, confirmation_token,
  email_change, email_change_token_new, recovery_token
)
SELECT
  gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
  'bob@salespro.com',
  crypt('Sales123!', gen_salt('bf')),
  now(),
  jsonb_build_object('full_name', 'Bob Martinez', 'role', 'sales-man'),
  now(), now(), '', '', '', ''
WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'bob@salespro.com');

-- Sales person 3: carol@salespro.com / Sales123!
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password, email_confirmed_at,
  raw_user_meta_data, created_at, updated_at, confirmation_token,
  email_change, email_change_token_new, recovery_token
)
SELECT
  gen_random_uuid(), '00000000-0000-0000-0000-000000000000',
  'carol@salespro.com',
  crypt('Sales123!', gen_salt('bf')),
  now(),
  jsonb_build_object('full_name', 'Carol Chen', 'role', 'sales-man'),
  now(), now(), '', '', '', ''
WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'carol@salespro.com');

-- ═══════════════════════════════════════════════════════════════
-- Step 2: Insert seed data (bypass RLS via SECURITY DEFINER)
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION seed_restaurants_and_orders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  admin_id UUID;
  alice_id UUID;
  bob_id UUID;
  carol_id UUID;
  r1_id CONSTANT UUID := 'a0000000-0000-0000-0000-000000000001';
  r2_id CONSTANT UUID := 'a0000000-0000-0000-0000-000000000002';
  r3_id CONSTANT UUID := 'a0000000-0000-0000-0000-000000000003';
  r4_id CONSTANT UUID := 'a0000000-0000-0000-0000-000000000004';
  r5_id CONSTANT UUID := 'a0000000-0000-0000-0000-000000000005';
BEGIN
  -- Get user IDs from profiles (created by trigger)
  SELECT id INTO admin_id FROM profiles WHERE email = 'bonibridge@gmail.com' LIMIT 1;
  SELECT id INTO alice_id FROM profiles WHERE email = 'alice@salespro.com' LIMIT 1;
  SELECT id INTO bob_id FROM profiles WHERE email = 'bob@salespro.com' LIMIT 1;
  SELECT id INTO carol_id FROM profiles WHERE email = 'carol@salespro.com' LIMIT 1;

  -- ═══════════════════════════════════════════════════════════
  -- Restaurants
  -- ═══════════════════════════════════════════════════════════
  INSERT INTO restaurants (id, name, address, owner_id, created_at) VALUES
    (r1_id, 'Downtown Bistro', '123 Main Street, Downtown', admin_id, '2025-12-01')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO restaurants (id, name, address, owner_id, created_at) VALUES
    (r2_id, 'Riverside Grill', '456 River Road, Riverside', alice_id, '2025-12-05')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO restaurants (id, name, address, owner_id, created_at) VALUES
    (r3_id, 'Golden Dragon', '789 Oak Avenue, Midtown', bob_id, '2025-12-10')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO restaurants (id, name, address, owner_id, created_at) VALUES
    (r4_id, 'Pacific Catch', '321 Harbor Blvd, Seaport', carol_id, '2025-12-15')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO restaurants (id, name, address, owner_id, created_at) VALUES
    (r5_id, 'The Garden Café', '555 Park Lane, Uptown', admin_id, '2026-01-05')
  ON CONFLICT (id) DO NOTHING;

  -- ═══════════════════════════════════════════════════════════
  -- Orders (mix of paid/unpaid, spread across months)
  -- ═══════════════════════════════════════════════════════════
  -- December 2025 orders
  INSERT INTO orders (restaurant_id, sales_person_id, item_name, item_amount, item_cost_per_amount, amount, status, purchase_type, order_date, notes) VALUES
    (r1_id, alice_id, 'Large Pepperoni Pizza', 2, 12.50, 25.00, 'paid', 'restaurant', '2025-12-02', 'Weekly catering order'),
    (r1_id, alice_id, 'Garden Salad x5', 5, 9.00, 45.00, 'paid', 'restaurant', '2025-12-05', 'Office lunch event'),
    (r2_id, bob_id, 'BBQ Ribs Platter', 1, 89.99, 89.99, 'paid', 'restaurant', '2025-12-08', ''),
    (r2_id, bob_id, 'Grilled Salmon', 2, 17.25, 34.50, 'unpaid', 'restaurant', '2025-12-10', 'Pending client approval'),
    (r3_id, carol_id, 'Kung Pao Chicken', 1, 18.75, 18.75, 'paid', 'restaurant', '2025-12-12', ''),
    (r3_id, carol_id, 'Dim Sum Combo', 2, 21.00, 42.00, 'paid', 'restaurant', '2025-12-15', 'Regular reorder'),
    (r4_id, alice_id, 'Fish & Chips', 1, 22.50, 22.50, 'unpaid', 'restaurant', '2025-12-18', ''),
    (r4_id, bob_id, 'Lobster Roll', 1, 29.99, 29.99, 'paid', 'restaurant', '2025-12-20', 'Holiday special order'),
    (r1_id, carol_id, 'Margherita Pizza', 1, 19.99, 19.99, 'paid', 'restaurant', '2025-12-22', ''),
    (r5_id, alice_id, 'Avocado Toast', 1, 15.50, 15.50, 'unpaid', 'restaurant', '2025-12-28', '');

  -- January 2026 orders
  INSERT INTO orders (restaurant_id, sales_person_id, item_name, item_amount, item_cost_per_amount, amount, status, purchase_type, order_date, notes) VALUES
    (r5_id, alice_id, 'Breakfast Burrito', 1, 12.99, 12.99, 'paid', 'restaurant', '2026-01-03', ''),
    (r5_id, bob_id, 'Quinoa Bowl', 2, 8.25, 16.50, 'paid', 'restaurant', '2026-01-05', 'Health menu launch'),
    (r1_id, bob_id, 'Spaghetti Carbonara', 1, 28.99, 28.99, 'paid', 'restaurant', '2026-01-08', ''),
    (r1_id, carol_id, 'Tiramisu x10', 10, 5.50, 55.00, 'unpaid', 'catering', '2026-01-10', 'Dessert catering'),
    (r2_id, alice_id, 'Steak Dinner', 1, 49.99, 49.99, 'paid', 'restaurant', '2026-01-12', 'VIP client dinner'),
    (r2_id, bob_id, 'Caesar Salad', 1, 14.99, 14.99, 'paid', 'restaurant', '2026-01-15', ''),
    (r3_id, carol_id, 'Szechuan Noodles', 1, 16.75, 16.75, 'unpaid', 'restaurant', '2026-01-18', ''),
    (r3_id, alice_id, 'Spring Rolls x20', 20, 1.90, 38.00, 'paid', 'restaurant', '2026-01-20', 'Party platter'),
    (r4_id, carol_id, 'Clam Chowder', 1, 12.50, 12.50, 'paid', 'restaurant', '2026-01-22', ''),
    (r4_id, bob_id, 'Seafood Platter', 1, 65.00, 65.00, 'unpaid', 'restaurant', '2026-01-25', 'Large group order');

  -- February 2026 orders
  INSERT INTO orders (restaurant_id, sales_person_id, item_name, item_amount, item_cost_per_amount, amount, status, purchase_type, order_date, notes) VALUES
    (r1_id, alice_id, 'Four Cheese Pizza', 1, 26.99, 26.99, 'paid', 'restaurant', '2026-02-01', ''),
    (r1_id, bob_id, 'Minestrone Soup', 1, 9.99, 9.99, 'paid', 'restaurant', '2026-02-03', ''),
    (r2_id, carol_id, 'Baby Back Ribs', 1, 35.99, 35.99, 'unpaid', 'restaurant', '2026-02-05', ''),
    (r2_id, alice_id, 'Loaded Nachos', 2, 9.50, 18.99, 'paid', 'restaurant', '2026-02-08', 'Game day order'),
    (r3_id, bob_id, 'Beef Chow Mein', 1, 22.50, 22.50, 'paid', 'restaurant', '2026-02-10', ''),
    (r3_id, carol_id, 'Wonton Soup', 1, 11.99, 11.99, 'unpaid', 'restaurant', '2026-02-12', ''),
    (r4_id, alice_id, 'Grilled Octopus', 1, 32.00, 32.00, 'paid', 'restaurant', '2026-02-15', 'Special occasion'),
    (r4_id, bob_id, 'Fish Tacos x6', 6, 4.50, 27.00, 'paid', 'restaurant', '2026-02-18', ''),
    (r5_id, carol_id, 'Veggie Wrap', 1, 13.50, 13.50, 'unpaid', 'restaurant', '2026-02-20', ''),
    (r5_id, alice_id, 'Smoothie Bowl', 1, 11.99, 11.99, 'paid', 'restaurant', '2026-02-22', '');

  -- March 2026 orders (current month)
  INSERT INTO orders (restaurant_id, sales_person_id, item_name, item_amount, item_cost_per_amount, amount, status, purchase_type, order_date, notes) VALUES
    (r1_id, alice_id, 'Mushroom Risotto', 1, 31.99, 31.99, 'paid', 'restaurant', '2026-03-01', ''),
    (r1_id, bob_id, 'Bruschetta x8', 8, 3.50, 28.00, 'paid', 'catering', '2026-03-03', 'Appetizer catering'),
    (r2_id, carol_id, 'Smoked Brisket', 1, 58.99, 58.99, 'paid', 'restaurant', '2026-03-05', ''),
    (r2_id, alice_id, 'Mac & Cheese', 2, 8.50, 16.99, 'unpaid', 'restaurant', '2026-03-07', ''),
    (r3_id, bob_id, 'Sweet & Sour Pork', 1, 20.50, 20.50, 'paid', 'restaurant', '2026-03-08', ''),
    (r3_id, carol_id, 'Fried Rice', 1, 14.99, 14.99, 'paid', 'restaurant', '2026-03-10', ''),
    (r4_id, alice_id, 'Crab Cakes', 2, 19.00, 38.00, 'unpaid', 'restaurant', '2026-03-12', ''),
    (r4_id, bob_id, 'Shrimp Scampi', 1, 29.99, 29.99, 'paid', 'restaurant', '2026-03-14', ''),
    (r5_id, carol_id, 'Acai Bowl', 1, 14.50, 14.50, 'paid', 'restaurant', '2026-03-16', ''),
    (r5_id, alice_id, 'Cold Brew Coffee x5', 5, 4.50, 22.50, 'unpaid', 'catering', '2026-03-18', 'Bulk coffee order');
END;
$$;

-- Run the seed function
SELECT seed_restaurants_and_orders();

-- Clean up the helper function (no longer needed)
DROP FUNCTION IF EXISTS seed_restaurants_and_orders();

-- ═══════════════════════════════════════════════════════════════
-- Summary
-- ═══════════════════════════════════════════════════════════════
DO $$
DECLARE
  user_count INT;
  restaurant_count INT;
  order_count INT;
  paid_count INT;
  unpaid_count INT;
BEGIN
  SELECT COUNT(*) INTO user_count FROM profiles;
  SELECT COUNT(*) INTO restaurant_count FROM restaurants;
  SELECT COUNT(*) INTO order_count FROM orders;
  SELECT COUNT(*) INTO paid_count FROM orders WHERE status = 'paid';
  SELECT COUNT(*) INTO unpaid_count FROM orders WHERE status = 'unpaid';

  RAISE NOTICE '═══════════════════════════════════';
  RAISE NOTICE 'Seed data inserted successfully!';
  RAISE NOTICE '═══════════════════════════════════';
  RAISE NOTICE 'Users:       %', user_count;
  RAISE NOTICE 'Restaurants: %', restaurant_count;
  RAISE NOTICE 'Orders:      % (paid: %, unpaid: %)', order_count, paid_count, unpaid_count;
  RAISE NOTICE '═══════════════════════════════════';
END;
$$;
