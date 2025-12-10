-- Add scan_type and scan_window columns to rfid_scans_history table
-- These columns track whether a scan is time-in or time-out, and the scan window

ALTER TABLE public.rfid_scans_history
ADD COLUMN IF NOT EXISTS scan_type text DEFAULT 'time-in' CHECK (scan_type IN ('time-in', 'time-out'));

ALTER TABLE public.rfid_scans_history
ADD COLUMN IF NOT EXISTS scan_window text DEFAULT 'standard' CHECK (scan_window IN ('first', 'second', 'standard'));
