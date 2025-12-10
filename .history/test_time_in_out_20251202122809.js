// Test script for Time-In/Time-Out SMS functionality
// Run with: node test_time_in_out.js

import RFIDDatabaseServer from './src/js/rfid-db-server.js';

// Mock Supabase client for testing
const mockSupabase = {
    from: (table) => ({
        select: (columns) => ({
            eq: (column, value) => ({
                eq: (column2, value2) => ({
                    single: () => Promise.resolve({
                        data: table === 'students' ? {
                            id: 1,
                            rfid: 'STU001',
                            name: 'John Doe',
                            parent_number: '+1234567890',
                            grade: '5',
                            student_number: 'STU001'
                        } : null,
                        error: null
                    }),
                    gte: (column3, value3) => ({
                        lte: (column4, value4) => Promise.resolve({
                            data: table === 'rfid_scans' ? [] : [], // Return empty array for scan count
                            error: null
                        })
                    })
                }),
                gte: (column3, value3) => ({
                    lte: (column4, value4) => Promise.resolve({
                        data: table === 'rfid_scans' ? [] : [],
                        error: null
                    })
                })
            }),
            order: (column, options) => ({
                limit: (num) => Promise.resolve({
                    data: table === 'rfid_scans' ? [{ id: 1 }] : [],
                    error: null
                })
            })
        }),
        insert: (data) => ({
            select: () => Promise.resolve({
                data: [{ id: 1 }],
                error: null
            })
        }),
        update: (data) => ({
            eq: (column, value) => ({
                eq: (column2, value2) => ({
                    eq: (column3, value3) => Promise.resolve({
                        error: null
                    })
                })
            })
        })
    })
};

class TestRFIDServer extends RFIDDatabaseServer {
    constructor() {
        super();
        this.supabase = mockSupabase;
        this.isArduinoConnected = true; // Mock Arduino connection
    }

    async sendSMS(phoneNumber, message) {
        console.log(`📤 MOCK SMS to ${phoneNumber}: "${message}"`);
        return true; // Always succeed in tests
    }
}

async function runTests() {
    console.log('🧪 Starting Time-In/Time-Out SMS Tests...\n');

    const server = new TestRFIDServer();

    // Test 1: First scan (Time-In)
    console.log('📋 Test 1: First Scan (Time-In)');
    const scan1 = {
        id: 1,
        rfid: 'STU001',
        scanned_at: new Date().toISOString(),
        student_id: 1,
        student_name: 'John Doe'
    };

    await server.sendSMSNotification(scan1);
    console.log('✅ Test 1 completed\n');

    // Test 2: Second scan (Time-Out)
    console.log('📋 Test 2: Second Scan (Time-Out)');
    // Mock that student has already scanned once today
    server.getStudentScanCountToday = async () => 1;

    const scan2 = {
        id: 2,
        rfid: 'STU001',
        scanned_at: new Date().toISOString(),
        student_id: 1,
        student_name: 'John Doe'
    };

    await server.sendSMSNotification(scan2);
    console.log('✅ Test 2 completed\n');

    // Test 3: Different student first scan
    console.log('📋 Test 3: Different Student First Scan');
    server.getStudentScanCountToday = async () => 0; // Reset count

    const scan3 = {
        id: 3,
        rfid: 'STU002',
        scanned_at: new Date().toISOString(),
        student_id: 2,
        student_name: 'Jane Smith'
    };

    await server.sendSMSNotification(scan3);
    console.log('✅ Test 3 completed\n');

    console.log('🎉 All tests completed successfully!');
    console.log('\n📝 Expected Results:');
    console.log('1. First scan should send "has arrived at" message');
    console.log('2. Second scan should send "has left at" message');
    console.log('3. Different student should send "has arrived at" message');
}

runTests().catch(console.error);
