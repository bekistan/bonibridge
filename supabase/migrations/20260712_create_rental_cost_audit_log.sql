-- ═══════════════════════════════════════════════════════════════
-- Migration: Create rental_cost_audit_log table
-- Run this in the Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS rental_cost_audit_log (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  rental_id UUID REFERENCES material_rentals(id) ON DELETE CASCADE NOT NULL,
  changed_by UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  old_rental_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  new_rental_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  old_total_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  new_total_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  changed_at TIMESTAMPTZ DEFAULT NOW(),
  action TEXT NOT NULL DEFAULT 'update'
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_rental_cost_audit_rental_id ON rental_cost_audit_log(rental_id);
CREATE INDEX IF NOT EXISTS idx_rental_cost_audit_changed_at ON rental_cost_audit_log(changed_at);
CREATE INDEX IF NOT EXISTS idx_rental_cost_audit_changed_by ON rental_cost_audit_log(changed_by);

-- Enable RLS
ALTER TABLE IF EXISTS rental_cost_audit_log ENABLE ROW LEVEL SECURITY;

-- Admin-only access
DROP POLICY IF EXISTS "Admins can view audit log" ON rental_cost_audit_log;
CREATE POLICY "Admins can view audit log"
  ON rental_cost_audit_log FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert audit log" ON rental_cost_audit_log;
CREATE POLICY "Admins can insert audit log"
  ON rental_cost_audit_log FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);
