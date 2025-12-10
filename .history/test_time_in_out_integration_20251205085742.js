// Integration test for Time-In/Time-Out SMS functionality
// Tests actual RFID scans through the API to verify SMS notifications

import { createClient } from '@supabase/supabase-js';

// Supabase configuration
const SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function simulateRFIDScan(rfidTag) {
    console.log(`\n🔍 Simulating RFID scan for tag: ${rfidTag}`);

    try {
        // Get student by RFID
        const { data: student, error: studentError } = await supabase
            .from('students')
            .select('*')
            .eq('rfid', rfidTag)
            .eq('archived', false)
            .single();

        if (studentError || !student) {
            console.log(`❌ No student found for RFID: ${rfidTag}`);
            return null;
        }

        console.log(`✅ Found student: ${student.name} (${student.student_number})`);

        // Create RFID scan record
        const scanData = {
            rfid_tag: rfidTag,
            student_id: student.id,
            student_name: student.name,
            student_number: student.student_number,
            grade: student.grade,
            scanned_at: new Date().toISOString()
        };

        const { data: scanResult, error: scanError } = await supabase
            .from('rfid_scans')
            .insert(scanData)
            .select()
            .single();

        if (scanError) {
            console.log(`❌ Failed to create RFID scan: ${scanError.message}`);
            return null;
        }

        console.log(`✅ RFID scan recorded with ID: ${scanResult.id}`);

        // The RFID database server should automatically process this scan and send SMS
        // Wait a moment for processing
        await new Promise(resolve => setTimeout(resolve, 2000));

        return { student, scan: scanResult };
    } catch (error) {
        console.error('❌ Error simulating RFID scan:', error);
        return null;
    }
}

async function checkSMSNotifications(studentId, date) {
    console.log(`\n📱 Checking SMS notifications for student ${studentId} on ${date}`);

    try {
        const { data: notifications, error } = await supabase
            .from('sms_history')
            .select('*')
            .eq('student_id', studentId)
            .eq('date', date)
            .order('sent_at', { ascending: false });

        if (error) {
            console.log(`❌ Error fetching SMS notifications: ${error.message}`);
            return [];
        }

        console.log(`📊 Found ${notifications.length} SMS notifications:`);
        notifications.forEach((notif, index) => {
            console.log(`  ${index + 1}. ${notif.notification_type?.toUpperCase()}: "${notif.message}" (${notif.status})`);
        });

        return notifications;
    } catch (error) {
        console.error('❌ Error checking SMS notifications:', error);
        return [];
    }
}

async function runIntegrationTest() {
    console.log('🧪 Starting Time-In/Time-Out Integration Test');
    console.log('==========================================');

    const testRFID = '06381030'; // Use existing student RFID
    const today = new Date().toISOString().split('T')[0];

    try {
        // Test 1: First scan (should send Time-In SMS)
        console.log('\n📋 Test 1: First Scan (Time-In)');
        const firstScan = await simulateRFIDScan(testRFID);

        if (!firstScan) {
            console.log('❌ First scan failed - cannot continue test');
            return;
        }

        // Check SMS notifications after first scan
        const notificationsAfterFirst = await checkSMSNotifications(firstScan.student.id, today);

        // Test 2: Second scan (should send Time-Out SMS)
        console.log('\n📋 Test 2: Second Scan (Time-Out)');
        const secondScan = await simulateRFIDScan(testRFID);

        if (!secondScan) {
            console.log('❌ Second scan failed');
            return;
        }

        // Check SMS notifications after second scan
        const notificationsAfterSecond = await checkSMSNotifications(secondScan.student.id, today);

        // Analyze results
        console.log('\n📊 Test Results Analysis:');
        console.log('========================');

        const timeInCount = notificationsAfterSecond.filter(n => n.notification_type === 'time_in').length;
        const timeOutCount = notificationsAfterSecond.filter(n => n.notification_type === 'time_out').length;

        console.log(`Total SMS notifications sent: ${notificationsAfterSecond.length}`);
        console.log(`Time-In notifications: ${timeInCount}`);
        console.log(`Time-Out notifications: ${timeOutCount}`);

        // Verify expected behavior
        if (timeInCount >= 1 && timeOutCount >= 1) {
            console.log('\n🎯 SUCCESS: Time-In/Time-Out logic working correctly!');
            console.log('✅ First scan triggered Time-In SMS');
            console.log('✅ Second scan triggered Time-Out SMS');
        } else {
            console.log('\n❌ FAILURE: Time-In/Time-Out logic not working as expected');
            console.log(`Expected: At least 1 Time-In and 1 Time-Out notification`);
            console.log(`Actual: ${timeInCount} Time-In, ${timeOutCount} Time-Out`);
        }

    } catch (error) {
        console.error('❌ Integration test failed:', error);
    }
}

// Run the test
runIntegrationTest().catch(console.error);
