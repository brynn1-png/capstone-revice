// Test SMS Integration for Student Scans
// Run this script to test the SMS sending functionality

import ApiService from './src/js/api.js';
import RFIDMonitor from './src/js/rfid-monitor.js';

// Test function
async function testSMSIntegration() {
    console.log('Testing SMS integration...');

    try {
        // First, fetch students to find one with a parent phone number
        const students = await ApiService.fetchStudents();
        console.log(`Found ${students.length} students`);

        // Find a student with parent phone number
        const studentWithPhone = students.find(s => s.parent_number && s.parent_number.trim());
        if (!studentWithPhone) {
            console.log('No student found with parent phone number. Please add a student with parent_number first.');
            return;
        }

        console.log(`Testing with student: ${studentWithPhone.name}, RFID: ${studentWithPhone.rfid}, Phone: ${studentWithPhone.parent_number}`);

        // Test manual scan
        console.log('Triggering manual scan...');
        await RFIDMonitor.manualScan(studentWithPhone.rfid);

        console.log('Manual scan completed. Check console logs for SMS sending status.');

    } catch (error) {
        console.error('Test failed:', error);
    }
}

// Run the test
testSMSIntegration();
