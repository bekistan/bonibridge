-- Run this in the Supabase SQL Editor to set up the database

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Profiles table (extends auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'sales-man')) DEFAULT 'sales-man',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Restaurants table
CREATE TABLE IF NOT EXISTS restaurants (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT DEFAULT '',
  owner_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Orders (Purchases) table
CREATE TABLE IF NOT EXISTS orders (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE NOT NULL,
  sales_person_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  item_name TEXT NOT NULL,
  item_amount DECIMAL(10,2) NOT NULL DEFAULT 1 CHECK (item_amount >= 0),
  item_cost_per_amount DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (item_cost_per_amount >= 0),
  amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
  status TEXT NOT NULL CHECK (status IN ('paid', 'unpaid')),
  purchase_type TEXT NOT NULL CHECK (purchase_type IN ('restaurant', 'catering')) DEFAULT 'restaurant',
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ═══════════════════════════════════════════════════════════════
-- Material Rentals table
-- ═══════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS material_rentals (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  store_name TEXT NOT NULL,
  item_name TEXT NOT NULL,
  quantity DECIMAL(10,2) NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  rental_cost DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (rental_cost >= 0),
  total_cost DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  category TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '',
  rented_by UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  rental_date DATE NOT NULL DEFAULT CURRENT_DATE,
  return_date DATE DEFAULT NULL,
  status TEXT NOT NULL CHECK (status IN ('rented', 'returned')) DEFAULT 'rented',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_id ON orders(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_orders_sales_person_id ON orders(sales_person_id);
CREATE INDEX IF NOT EXISTS idx_orders_order_date ON orders(order_date);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_restaurants_owner_id ON restaurants(owner_id);

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_orders_updated_at ON orders;
CREATE TRIGGER update_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_material_rentals_updated_at ON material_rentals;
CREATE TRIGGER update_material_rentals_updated_at
  BEFORE UPDATE ON material_rentals
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ═══════════════════════════════════════════════════════════════
-- RLS Helper: is_admin()
-- Uses SECURITY DEFINER to bypass RLS and avoid infinite recursion
-- (the old approach of querying profiles recursively caused error 42P17)
-- ═══════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Row Level Security
ALTER TABLE IF EXISTS profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS material_rentals ENABLE ROW LEVEL SECURITY;

-- ═══════════════════════════════════════════════════════════════
-- Profiles policies
-- ═══════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can view all profiles" ON profiles;
CREATE POLICY "Admins can view all profiles"
  ON profiles FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update profiles" ON profiles;
CREATE POLICY "Admins can update profiles"
  ON profiles FOR UPDATE
  USING (public.is_admin());

-- ═══════════════════════════════════════════════════════════════
-- Restaurants policies
-- ═══════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Admins can manage restaurants" ON restaurants;
CREATE POLICY "Admins can manage restaurants"
  ON restaurants FOR ALL
  USING (public.is_admin());

DROP POLICY IF EXISTS "Sales-man can view restaurants" ON restaurants;
CREATE POLICY "Sales-man can view restaurants"
  ON restaurants FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- ═══════════════════════════════════════════════════════════════
-- Orders policies
-- ═══════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Users can view orders" ON orders;
CREATE POLICY "Users can view orders"
  ON orders FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Sales-man can insert orders" ON orders;
CREATE POLICY "Sales-man can insert orders"
  ON orders FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Sales-man can update own orders" ON orders;
CREATE POLICY "Sales-man can update own orders"
  ON orders FOR UPDATE
  USING (
    sales_person_id = auth.uid() OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admins can delete orders" ON orders;
CREATE POLICY "Admins can delete orders"
  ON orders FOR DELETE
  USING (public.is_admin());

-- ═══════════════════════════════════════════════════════════════
-- Material Rentals policies
-- ═══════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "Users can view material rentals" ON material_rentals;
CREATE POLICY "Users can view material rentals"
  ON material_rentals FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Users can insert material rentals" ON material_rentals;
CREATE POLICY "Users can insert material rentals"
  ON material_rentals FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Users can update material rentals" ON material_rentals;
CREATE POLICY "Users can update material rentals"
  ON material_rentals FOR UPDATE
  USING (
    rented_by = auth.uid() OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admins can delete material rentals" ON material_rentals;
CREATE POLICY "Admins can delete material rentals"
  ON material_rentals FOR DELETE
  USING (public.is_admin());

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  default_role TEXT;
BEGIN
  default_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'sales-man');
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    default_role
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();
