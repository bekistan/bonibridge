-- ═══════════════════════════════════════════════════════════════
-- Migration: Add purchase_type column to orders table
-- Run this in the Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS purchase_type TEXT NOT NULL
  CHECK (purchase_type IN ('restaurant', 'catering'))
  DEFAULT 'restaurant';

-- Backfill any existing rows that may have been created before this column existed
UPDATE orders SET purchase_type = 'restaurant' WHERE purchase_type IS NULL;
