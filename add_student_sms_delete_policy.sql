-- Add DELETE policy for student_sms table
-- This allows the clearAllRfidScans function to delete SMS records

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_sms' AND policyname = 'student_sms_delete_anon'
  ) THEN
    CREATE POLICY student_sms_delete_anon ON public.student_sms FOR DELETE USING (true);
  END IF;
END$$;
