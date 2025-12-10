-- New Attendance Table Schema for RFID Attendance System
-- This creates a comprehensive attendance table that integrates with RFID scans
-- Run this in Supabase SQL editor to create the new attendance table

-- Create the new attendance_records table
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id BIGINT REFERENCES public.students(id) ON DELETE CASCADE,
  student_number TEXT,
  student_name TEXT NOT NULL,
  rfid_tag TEXT NOT NULL,
  grade TEXT,
  section TEXT,
  scan_date DATE NOT NULL,
  scan_time TIME WITHOUT TIME ZONE NOT NULL DEFAULT NOW()::TIME,
  scan_timestamp TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  attendance_status TEXT NOT NULL CHECK (attendance_status IN ('present', 'late', 'absent', 'excused')) DEFAULT 'present',
  check_in_time TIME WITHOUT TIME ZONE,
  check_out_time TIME WITHOUT TIME ZONE,
  total_hours DECIMAL(4,2),
  notes TEXT,
  marked_by TEXT DEFAULT 'system', -- 'system' for RFID, 'manual' for admin entry
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),

  -- Ensure one attendance record per student per day
  CONSTRAINT attendance_records_unique_per_student_day UNIQUE (student_id, scan_date)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_attendance_records_student_id ON public.attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_rfid_tag ON public.attendance_records(rfid_tag);
CREATE INDEX IF NOT EXISTS idx_attendance_records_scan_date ON public.attendance_records(scan_date);
CREATE INDEX IF NOT EXISTS idx_attendance_records_grade ON public.attendance_records(grade);
CREATE INDEX IF NOT EXISTS idx_attendance_records_status ON public.attendance_records(attendance_status);
CREATE INDEX IF NOT EXISTS idx_attendance_records_student_number ON public.attendance_records(student_number);

-- Create a composite index for common queries
CREATE INDEX IF NOT EXISTS idx_attendance_records_date_grade ON public.attendance_records(scan_date, grade);

-- Create a function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create trigger to automatically update updated_at
DROP TRIGGER IF EXISTS update_attendance_records_updated_at ON public.attendance_records;
CREATE TRIGGER update_attendance_records_updated_at
    BEFORE UPDATE ON public.attendance_records
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Create a function to populate attendance fields from student data
CREATE OR REPLACE FUNCTION populate_attendance_from_student()
RETURNS TRIGGER AS $$
BEGIN
  -- Only populate if fields are null
  IF NEW.student_name IS NULL OR NEW.student_number IS NULL OR NEW.grade IS NULL THEN
    SELECT
      COALESCE(NEW.student_name, s.name),
      COALESCE(NEW.student_number, s.student_number),
      COALESCE(NEW.grade, s.grade),
      COALESCE(NEW.section, s.section_name)
    INTO NEW.student_name, NEW.student_number, NEW.grade, NEW.section
    FROM public.students s
    WHERE s.id = NEW.student_id;
  END IF;

  -- Set check_in_time if this is the first scan of the day
  IF NEW.check_in_time IS NULL THEN
    NEW.check_in_time = NEW.scan_time;
  END IF;

  -- Auto-determine attendance status based on scan time
  IF NEW.attendance_status = 'present' AND NEW.scan_time > '08:00:00'::TIME THEN
    NEW.attendance_status = 'late';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to populate attendance fields
DROP TRIGGER IF EXISTS trg_populate_attendance_from_student ON public.attendance_records;
CREATE TRIGGER trg_populate_attendance_from_student
    BEFORE INSERT ON public.attendance_records
    FOR EACH ROW
    EXECUTE FUNCTION populate_attendance_from_student();

-- Enable Row Level Security
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

-- Create RLS policies (permissive for development)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'attendance_records' AND policyname = 'attendance_records_select_anon'
  ) THEN
    CREATE POLICY attendance_records_select_anon ON public.attendance_records FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'attendance_records' AND policyname = 'attendance_records_insert_anon'
  ) THEN
    CREATE POLICY attendance_records_insert_anon ON public.attendance_records FOR INSERT WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'attendance_records' AND policyname = 'attendance_records_update_anon'
  ) THEN
    CREATE POLICY attendance_records_update_anon ON public.attendance_records FOR UPDATE USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'attendance_records' AND policyname = 'attendance_records_delete_anon'
  ) THEN
    CREATE POLICY attendance_records_delete_anon ON public.attendance_records FOR DELETE USING (true);
  END IF;
END$$;

-- Add to realtime publication for live updates
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'attendance_records'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_records;
  END IF;
END$$;

-- Create a view for daily attendance summary
CREATE OR REPLACE VIEW daily_attendance_summary AS
SELECT
    scan_date,
    grade,
    section,
    attendance_status,
    COUNT(*) as count,
    COUNT(DISTINCT student_id) as unique_students
FROM attendance_records
GROUP BY scan_date, grade, section, attendance_status
ORDER BY scan_date DESC, grade, section, attendance_status;

-- Create a view for student attendance history
CREATE OR REPLACE VIEW student_attendance_history AS
SELECT
    ar.student_id,
    ar.student_number,
    ar.student_name,
    ar.grade,
    ar.section,
    ar.scan_date,
    ar.attendance_status,
    ar.check_in_time,
    ar.check_out_time,
    ar.total_hours,
    ar.notes,
    ar.marked_by,
    ar.created_at
FROM attendance_records ar
ORDER BY ar.student_name, ar.scan_date DESC;

-- Verify the table structure
SELECT
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'attendance_records' AND table_schema = 'public'
ORDER BY ordinal_position;

-- Optional: Migration script to populate from existing rfid_scans data
-- Uncomment and run this if you want to migrate existing RFID scan data
/*
INSERT INTO public.attendance_records (
    student_id,
    student_number,
    student_name,
    rfid_tag,
    grade,
    scan_date,
    scan_time,
    scan_timestamp,
    attendance_status,
    marked_by
)
SELECT
    s.id as student_id,
    rs.student_number,
    rs.name as student_name,
    rs.rfid_tag,
    rs.grade,
    rs.scanned_at::DATE as scan_date,
    rs.scanned_at::TIME as scan_time,
    rs.scanned_at as scan_timestamp,
    CASE
        WHEN rs.scanned_at::TIME > '08:00:00'::TIME THEN 'late'
        ELSE 'present'
    END as attendance_status,
    'system' as marked_by
FROM public.rfid_scans rs
LEFT JOIN public.students s ON s.student_number = rs.student_number
WHERE rs.processed = true
AND NOT EXISTS (
    SELECT 1 FROM public.attendance_records ar
    WHERE ar.student_id = s.id AND ar.scan_date = rs.scanned_at::DATE
)
ON CONFLICT (student_id, scan_date) DO NOTHING;
*/
