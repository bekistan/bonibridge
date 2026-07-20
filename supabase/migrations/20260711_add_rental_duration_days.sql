-- ═══════════════════════════════════════════════════════════════
-- Migration: Add rental_duration_days column to material_rentals
-- Run this in the Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE material_rentals
  ADD COLUMN IF NOT EXISTS rental_duration_days INTEGER NOT NULL DEFAULT 1 CHECK (rental_duration_days >= 1);

-- Backfill existing rows with a default duration of 1 day
UPDATE material_rentals SET rental_duration_days = 1 WHERE rental_duration_days IS NULL;
