import ApiService from './src/js/api.js';
import systemClock from './src/js/clock-api.js';

// Set up Supabase credentials (same as in dashboard.html)
window.SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
window.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

// Initialize Supabase client
import { createClient } from '@supabase/supabase-js';
window.supabaseClient = createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

async function testRFIDScan(rfidTag) {
    console.log(`\n=== Testing RFID Scan: ${rfidTag} ===`);
    console.log(`Timestamp: ${new Date().toISOString()}`);

    try {
        // Step 1: Find student by RFID
        console.log(`\n1. Looking up student by RFID: ${rfidTag}`);
        const { data: student, error } = await ApiService.getStudentByRfid(rfidTag);

        if (error) {
            console.error('❌ Error finding student by RFID:', error);
            return;
        }

        if (!student) {
            console.log('❌ No student found for RFID:', rfidTag);
            return;
        }

        console.log('✅ Student found:', {
            id: student.id,
            name: student.name,
            grade: student.grade,
            student_number: student.student_number,
            parent_number: student.parent_number
        });

        // Step 2: Store RFID scan in database
        console.log('\n2. Storing RFID scan in database...');
        const scanRecord = {
            rfid_tag: rfidTag,
            student_id: student.id,
            student_name: student.name,
            student_number: student.student_number,
            grade: student.grade
        };

        console.log('Scan record:', scanRecord);
        const scanResult = await ApiService.addRfidScan(scanRecord);

        if (scanResult && scanResult.length > 0) {
            console.log('✅ RFID scan stored successfully');
        } else {
            console.error('❌ Failed to store RFID scan');
            return;
        }

        // Step 3: Process attendance
        console.log('\n3. Processing attendance...');
        const today = systemClock.today();
        const scanTime = systemClock.now();

        // Determine scan type (for now, always time-in)
        let scanType = 'time-in';
        let attendanceStatus = 'present';

        const attendanceRecord = {
            student_id: student.id,
            rfid_tag: rfidTag,
            date: today,
            status: attendanceStatus,
            grade: student.grade || '',
            student_name: student.name,
            time: scanTime.toLocaleTimeString(),
            scan_type: scanType,
            scan_window: 'standard',
            timestamp: scanTime.toISOString()
        };

        console.log('Attendance record:', attendanceRecord);
        const attendanceResult = await ApiService.addAttendanceRecord(attendanceRecord);

        if (attendanceResult && attendanceResult.length > 0) {
            console.log(`✅ Attendance record created for ${student.name} (${scanType})`);
        } else {
            console.error('❌ Failed to create attendance record');
            return;
        }

        // Step 4: Send SMS notification (using same logic as manual testing)
        console.log('\n4. Sending SMS notification...');

        if (!student.parent_number) {
            console.log('⚠️  No parent phone number available for student:', student.name);
            return;
        }

        const scanTypeText = scanType === 'time-in' ? 'arrived at' : scanType === 'time-out' ? 'departed from' : 'was marked present at';
        const timeString = scanTime.toLocaleTimeString('en-GB', { hour12: false });

        const message = `Your child ${student.name} has ${scanTypeText} school at ${timeString}`;

        console.log(`📱 Sending SMS to ${student.parent_number}: "${message}"`);

        try {
            const smsResult = await ApiService.sendSMS(student.parent_number.trim(), message);

            if (smsResult.success) {
                console.log('✅ SMS notification sent successfully');
                console.log('📨 Message ID:', smsResult.id || smsResult.messageId);
            } else {
                console.error('❌ SMS notification failed:', smsResult.error);
            }
        } catch (smsError) {
            console.error('❌ SMS sending error:', smsError.message);
        }

        console.log('\n=== RFID Scan Processing Complete ===\n');

    } catch (error) {
        console.error('❌ Error processing RFID scan:', error);
    }
}

// Test the RFID scan
testRFIDScan('06692483');
