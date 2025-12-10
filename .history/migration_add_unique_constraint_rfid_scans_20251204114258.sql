-- Migration to add unique constraint on rfid_scans to prevent redundancy
-- This prevents multiple scans per RFID tag per day

-- Add a generated column for scan_date
ALTER TABLE public.rfid_scans ADD COLUMN IF NOT EXISTS scan_date date GENERATED ALWAYS AS (scanned_at::date) STORED;

-- Add unique constraint to prevent multiple scans per RFID per day
ALTER TABLE public.rfid_scans ADD CONSTRAINT rfid_scans_unique_per_day UNIQUE (rfid_tag, scan_date);
