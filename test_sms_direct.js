// Direct SMS Integration Test
// Tests the automatic SMS sending functionality without browser dependencies

import ApiService from './src/js/api.js';
import systemClock from './src/js/clock-api.js';

// Set up Supabase credentials (same as in dashboard.html)
global.SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
global.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

// Initialize Supabase client
import { createClient } from '@supabase/supabase-js';
global.supabaseClient = createClient(global.SUPABASE_URL, global.SUPABASE_ANON_KEY);

async function testAutomaticSMS(rfidTag) {
    console.log(`\n=== Testing Automatic SMS for RFID: ${rfidTag} ===`);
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

        // Step 2: Process attendance and trigger SMS
        console.log('\n2. Processing attendance and sending SMS notification...');

        if (!student.parent_number) {
            console.log('⚠️  No parent phone number available for student:', student.name);
            return;
        }

        const scanTime = systemClock.now();
        const scanTypeText = 'arrived at'; // For time-in
        const timeString = scanTime.toLocaleTimeString('en-GB', { hour12: false });

        const message = `Your child ${student.name} has ${scanTypeText} school at ${timeString}`;

        console.log(`📱 Automatically sending SMS to ${student.parent_number}: "${message}"`);

        try {
            const smsResult = await ApiService.sendSMS(student.parent_number.trim(), message);

            if (smsResult.success) {
                console.log('✅ Automatic SMS notification sent successfully');
                console.log('📨 Message ID:', smsResult.id || smsResult.messageId);
            } else {
                console.error('❌ Automatic SMS notification failed:', smsResult.error);
            }
        } catch (smsError) {
            console.error('❌ SMS sending error:', smsError.message);
        }

        console.log('\n=== Automatic SMS Test Complete ===\n');

    } catch (error) {
        console.error('❌ Error in automatic SMS test:', error);
    }
}

// Test the automatic SMS with a known RFID tag
testAutomaticSMS('06692483');
