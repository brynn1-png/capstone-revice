-- RFID Scans Table Schema
-- This schema defines the rfid_scans table for storing RFID scan data with student credentials

-- Create the rfid_scans table
CREATE TABLE IF NOT EXISTS public.rfid_scans (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rfid_tag text NOT NULL,
    scanned_at timestamp without time zone NOT NULL DEFAULT now(),
    student_id bigint,
    student_name text,
    student_number text,
    grade varchar(255),
    processed boolean NOT NULL DEFAULT false,
    created_at timestamp without time zone NOT NULL DEFAULT now(),
    CONSTRAINT rfid_scans_student_id_fkey FOREIGN KEY (student_id)
        REFERENCES public.students(id) ON DELETE SET NULL
) TABLESPACE pg_default;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_rfid_scans_rfid_tag
    ON public.rfid_scans USING btree (rfid_tag) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_rfid_scans_scanned_at
    ON public.rfid_scans USING btree (scanned_at) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_rfid_scans_student_id
    ON public.rfid_scans USING btree (student_id) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_rfid_scans_processed
    ON public.rfid_scans USING btree (processed) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_rfid_scans_created_at
    ON public.rfid_scans USING btree (created_at) TABLESPACE pg_default;

-- Enable Row Level Security
ALTER TABLE public.rfid_scans ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for anonymous access (development mode)
-- In production, you should restrict these policies

-- Allow anonymous users to select RFID scans
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
    AND tablename = 'rfid_scans'
    AND policyname = 'rfid_scans_select_anon'
  ) THEN
    CREATE POLICY rfid_scans_select_anon ON public.rfid_scans FOR SELECT USING (true);
  END IF;
END$$;

-- Allow anonymous users to insert RFID scans
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
    AND tablename = 'rfid_scans'
    AND policyname = 'rfid_scans_insert_anon'
  ) THEN
    CREATE POLICY rfid_scans_insert_anon ON public.rfid_scans FOR INSERT WITH CHECK (true);
  END IF;
END$$;

-- Allow anonymous users to update RFID scans (for marking as processed)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
    AND tablename = 'rfid_scans'
    AND policyname = 'rfid_scans_update_anon'
  ) THEN
    CREATE POLICY rfid_scans_update_anon ON public.rfid_scans FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
END$$;

-- Allow anonymous users to delete RFID scans (for cleanup)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
    AND tablename = 'rfid_scans'
    AND policyname = 'rfid_scans_delete_anon'
  ) THEN
    CREATE POLICY rfid_scans_delete_anon ON public.rfid_scans FOR DELETE USING (true);
  END IF;
END$$;

-- Add to realtime publication for live updates
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
    AND schemaname = 'public'
    AND tablename = 'rfid_scans'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rfid_scans;
  END IF;
END$$;

-- Grant necessary permissions
GRANT ALL ON public.rfid_scans TO anon;
GRANT ALL ON public.rfid_scans TO authenticated;
GRANT USAGE ON SEQUENCE public.rfid_scans_id_seq TO anon;
GRANT USAGE ON SEQUENCE public.rfid_scans_id_seq TO authenticated;

-- Comments for documentation
COMMENT ON TABLE public.rfid_scans IS 'Stores RFID scan events with associated student information';
COMMENT ON COLUMN public.rfid_scans.id IS 'Primary key - auto-generated';
COMMENT ON COLUMN public.rfid_scans.rfid_tag IS 'The RFID tag value that was scanned';
COMMENT ON COLUMN public.rfid_scans.scanned_at IS 'Timestamp when the RFID tag was scanned';
COMMENT ON COLUMN public.rfid_scans.student_id IS 'Foreign key to students table (null if student not found)';
COMMENT ON COLUMN public.rfid_scans.student_name IS 'Student name at time of scan (denormalized for reporting)';
COMMENT ON COLUMN public.rfid_scans.student_number IS 'Student number at time of scan (denormalized for reporting)';
COMMENT ON COLUMN public.rfid_scans.grade IS 'Student grade at time of scan (denormalized for reporting)';
COMMENT ON COLUMN public.rfid_scans.processed IS 'Flag indicating if this scan has been processed for attendance';
COMMENT ON COLUMN public.rfid_scans.created_at IS 'Record creation timestamp';
