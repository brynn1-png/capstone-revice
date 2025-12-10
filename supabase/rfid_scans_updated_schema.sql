-- Updated RFID Scans Table Schema
-- This schema replaces student_id with student_number column
-- Run this in Supabase SQL editor to create/update the rfid_scans table

-- Drop existing table if it exists (backup data first if needed)
-- WARNING: This will drop the existing table. Make sure to backup data first!
-- DROP TABLE IF EXISTS public.rfid_scans;

-- Create the updated rfid_scans table with student_number column
create table if not exists public.rfid_scans (
  id bigint generated always as identity primary key,
  rfid_tag text not null,
  scanned_at timestamp without time zone not null default now(),
  student_number text null,  -- Changed from student_id to student_number
  grade text null,  -- Added grade column
  name text null,  -- Added name column
  processed boolean not null default false,
  created_at timestamp without time zone not null default now()
) TABLESPACE pg_default;

-- Create indexes for performance
create index if not exists idx_rfid_scans_rfid_tag on public.rfid_scans using btree (rfid_tag) TABLESPACE pg_default;
create index if not exists idx_rfid_scans_scanned_at on public.rfid_scans using btree (scanned_at) TABLESPACE pg_default;
create index if not exists idx_rfid_scans_processed on public.rfid_scans using btree (processed) TABLESPACE pg_default;
create index if not exists idx_rfid_scans_student_number on public.rfid_scans using btree (student_number) TABLESPACE pg_default;
create index if not exists idx_rfid_scans_grade on public.rfid_scans using btree (grade) TABLESPACE pg_default;
create index if not exists idx_rfid_scans_name on public.rfid_scans using btree (name) TABLESPACE pg_default;

-- If you have existing data and want to migrate it:
-- 1. First, ensure the students table has student_number column
-- 2. Run the migration script (rfid_scans_migration.sql) to populate student_number from existing data
-- 3. Then apply this updated schema if you want to recreate the table

-- Row Level Security (RLS) policies
alter table public.rfid_scans enable row level security;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_select_anon'
  ) THEN
    CREATE POLICY rfid_scans_select_anon ON public.rfid_scans FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_insert_anon'
  ) THEN
    CREATE POLICY rfid_scans_insert_anon ON public.rfid_scans FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_update_anon'
  ) THEN
    CREATE POLICY rfid_scans_update_anon ON public.rfid_scans FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_delete_anon'
  ) THEN
    CREATE POLICY rfid_scans_delete_anon ON public.rfid_scans FOR DELETE USING (true);
  END IF;
END$$;

-- Add to realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rfid_scans'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rfid_scans;
  END IF;
END$$;

-- Verify the table structure
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'rfid_scans' AND table_schema = 'public'
ORDER BY ordinal_position;
