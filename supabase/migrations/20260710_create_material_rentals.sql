-- ═══════════════════════════════════════════════════════════════
-- Migration: Create material_rentals table
-- Run this in the Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════

-- 1. Create the table
CREATE TABLE IF NOT EXISTS material_rentals (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  store_name TEXT NOT NULL,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  quantity DECIMAL(10,2) NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  rental_cost DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (rental_cost >= 0),
  total_cost DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  purpose TEXT NOT NULL DEFAULT '',
  rented_by UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  rental_date DATE NOT NULL DEFAULT CURRENT_DATE,
  return_date DATE DEFAULT NULL,
  status TEXT NOT NULL CHECK (status IN ('rented', 'returned')) DEFAULT 'rented',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create indexes
CREATE INDEX IF NOT EXISTS idx_material_rentals_rented_by ON material_rentals(rented_by);
CREATE INDEX IF NOT EXISTS idx_material_rentals_rental_date ON material_rentals(rental_date);
CREATE INDEX IF NOT EXISTS idx_material_rentals_status ON material_rentals(status);
CREATE INDEX IF NOT EXISTS idx_material_rentals_category ON material_rentals(category);

-- 3. Create updated_at trigger
DROP TRIGGER IF EXISTS update_material_rentals_updated_at ON material_rentals;
CREATE TRIGGER update_material_rentals_updated_at
  BEFORE UPDATE ON material_rentals
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 4. Enable Row Level Security
ALTER TABLE IF EXISTS material_rentals ENABLE ROW LEVEL SECURITY;

-- 5. Create RLS policies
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
