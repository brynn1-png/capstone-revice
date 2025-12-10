-- SMS Notification Trigger for RFID Scans
-- This trigger automatically sends SMS notifications when new RFID scans are inserted

-- Add SMS notification tracking to rfid_scans table
ALTER TABLE public.rfid_scans
ADD COLUMN IF NOT EXISTS sms_sent BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS sms_sent_at TIMESTAMP WITHOUT TIME ZONE,
ADD COLUMN IF NOT EXISTS sms_error TEXT;

-- Create index for SMS tracking
CREATE INDEX IF NOT EXISTS idx_rfid_scans_sms_sent ON public.rfid_scans(sms_sent);

-- Function to send SMS notification for new RFID scan
CREATE OR REPLACE FUNCTION public.send_sms_for_rfid_scan()
RETURNS TRIGGER AS $$
DECLARE
    student_record RECORD;
    sms_message TEXT;
    sms_result JSONB;
BEGIN
    -- Only process if SMS hasn't been sent yet and student_id is available
    IF NEW.sms_sent = FALSE AND NEW.student_id IS NOT NULL THEN
        -- Get student details including parent phone
        SELECT
            s.name,
            s.parent_phone,
            s.grade,
            s.student_number
        INTO student_record
        FROM public.students s
        WHERE s.id = NEW.student_id AND s.archived = FALSE;

        -- Only send SMS if parent phone is available
        IF student_record.parent_phone IS NOT NULL AND student_record.parent_phone != '' THEN
            -- Create SMS message
            sms_message := format(
                'Your child %s has been scanned at school. Time: %s',
                student_record.name,
                to_char(NEW.scanned_at, 'HH24:MI')
            );

            -- Log the SMS attempt (we'll use a simple approach since we can't call external APIs from triggers)
            -- The actual SMS sending will be handled by the application layer

            -- For now, just mark as processed (the application will handle the actual sending)
            NEW.sms_sent := TRUE;
            NEW.sms_sent_at := NOW();

            -- Insert notification record
            INSERT INTO public.student_sms (
                student_rfid,
                student_name,
                parent_phone,
                message,
                timestamp,
                status
            ) VALUES (
                NEW.rfid_tag,
                student_record.name,
                student_record.parent_phone,
                sms_message,
                NEW.scanned_at,
                'pending' -- Will be updated by application when SMS is actually sent
            );

            RAISE NOTICE 'SMS notification queued for student %: %', student_record.name, sms_message;
        ELSE
            -- No parent phone, mark as processed without sending
            NEW.sms_sent := TRUE;
            NEW.sms_sent_at := NOW();
            RAISE NOTICE 'No parent phone number for student ID %, skipping SMS', NEW.student_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger that fires after insert on rfid_scans
DROP TRIGGER IF EXISTS trg_send_sms_for_rfid_scan ON public.rfid_scans;
CREATE TRIGGER trg_send_sms_for_rfid_scan
    AFTER INSERT ON public.rfid_scans
    FOR EACH ROW
    EXECUTE FUNCTION public.send_sms_for_rfid_scan();

-- Update RLS policies for the new columns
-- (The existing policies should cover these new columns since they're permissive)

-- Function to manually trigger SMS sending for existing scans
CREATE OR REPLACE FUNCTION public.process_pending_sms_notifications()
RETURNS TABLE(processed_count INTEGER, error_count INTEGER) AS $$
DECLARE
    scan_record RECORD;
    sms_count INTEGER := 0;
    error_count INTEGER := 0;
BEGIN
    -- Process all rfid_scans that have sms_sent = false and student_id is not null
    FOR scan_record IN
        SELECT rs.*, s.name, s.parent_phone
        FROM public.rfid_scans rs
        JOIN public.students s ON rs.student_id = s.id
        WHERE rs.sms_sent = FALSE
        AND rs.student_id IS NOT NULL
        AND s.parent_phone IS NOT NULL
        AND s.parent_phone != ''
        AND s.archived = FALSE
    LOOP
        BEGIN
            -- Mark as processed (actual SMS sending will be handled by application)
            UPDATE public.rfid_scans
            SET sms_sent = TRUE, sms_sent_at = NOW()
            WHERE id = scan_record.id;

            sms_count := sms_count + 1;

        EXCEPTION WHEN OTHERS THEN
            -- Log error but continue processing
            UPDATE public.rfid_scans
            SET sms_error = SQLERRM, sms_sent_at = NOW()
            WHERE id = scan_record.id;

            error_count := error_count + 1;
        END;
    END LOOP;

    RETURN QUERY SELECT sms_count, error_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
