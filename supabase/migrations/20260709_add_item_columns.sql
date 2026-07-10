-- Migration: Add item_amount and item_cost_per_amount columns to orders
-- Date: July 9, 2026

-- Add new columns with defaults for existing rows
ALTER TABLE orders ADD COLUMN IF NOT EXISTS item_amount DECIMAL(10,2) NOT NULL DEFAULT 1 CHECK (item_amount >= 0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS item_cost_per_amount DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (item_cost_per_amount >= 0);

-- Backfill existing rows: set item_amount=1 and item_cost_per_amount=amount for rows that still have defaults
UPDATE orders
SET item_amount = 1,
    item_cost_per_amount = amount
WHERE item_amount = 1 AND item_cost_per_amount = 0;
