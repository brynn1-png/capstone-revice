-- Migration script to populate student_number in rfid_scans table
-- from the student_number column in students table
-- Run this in Supabase SQL editor after updating the schema

-- Update rfid_scans to populate student_number based on matching rfid_tag with students.rfid
UPDATE public.rfid_scans
SET student_number = students.student_number
FROM public.students
WHERE rfid_scans.rfid_tag = students.rfid
AND rfid_scans.student_number IS NULL;  -- Only update if not already set

-- Verify the update - show populated records
SELECT
    rs.id,
    rs.rfid_tag,
    rs.scanned_at,
    rs.student_number,
    s.name as student_name,
    s.student_number as source_student_number
FROM public.rfid_scans rs
LEFT JOIN public.students s ON rs.rfid_tag = s.rfid
ORDER BY rs.id DESC
LIMIT 20;
