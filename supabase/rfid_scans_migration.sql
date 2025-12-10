-- Migration script to update rfid_scans table: add student_number column and populate with data from students table
-- Run this in Supabase SQL editor

-- Step 1: Add student_number column if it doesn't exist
ALTER TABLE public.rfid_scans ADD COLUMN IF NOT EXISTS student_number text;

-- Step 2: Populate student_number column with student numbers from students table
-- This will populate existing records based on the student_id foreign key
UPDATE public.rfid_scans
SET student_number = students.student_number
FROM public.students
WHERE rfid_scans.student_id = students.id
AND rfid_scans.student_number IS NULL;  -- Only update if not already set

-- Step 3: For future inserts, we keep the student_id for now but the code will use student_number
-- The application code has been updated to insert student_number directly

-- Verify the migration - show the populated data
SELECT
    rs.id,
    rs.rfid_tag,
    rs.scanned_at,
    rs.student_number,
    s.name as student_name,
    s.student_number as source_student_number
FROM public.rfid_scans rs
LEFT JOIN public.students s ON rs.student_id = s.id
ORDER BY rs.id DESC
LIMIT 10;
