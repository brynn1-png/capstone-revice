-- Migration to add notification_type column to sms_history table
-- Run this in your Supabase SQL editor

ALTER TABLE public.sms_history
ADD COLUMN IF NOT EXISTS notification_type text DEFAULT 'time_in';

-- Update existing records to have 'time_in' as default
UPDATE public.sms_history
SET notification_type = 'time_in'
WHERE notification_type IS NULL;

-- Add comment for documentation
COMMENT ON COLUMN public.sms_history.notification_type IS 'Type of SMS notification: time_in (arrival) or time_out (departure)';
