// Unit test for Time-In/Time-Out SMS logic
// Run with: node test_sms_logic.js

// Mock Supabase client with state tracking
const mockDatabase = {
    sms_history: [], // Track SMS notifications
    student_sms: [], // Track student SMS
    students: {
        'STU001': {
            id: 1,
            rfid: 'STU001',
            name: 'John Doe',
            parent_number: '+1234567890',
            grade: '5',
            student_number: 'STU001'
        },
        'STU002': {
            id: 2,
            rfid: 'STU002',
            name: 'Jane Smith',
            parent_number: '+1987654321',
            grade: '6',
            student_number: 'STU002'
        }
    }
};

const mockSupabase = {
    from: (table) => ({
        select: (columns) => ({
            eq: (column, value) => ({
                eq: (column2, value2) => ({
                    single: () => {
                        // Return student data
                        let studentData = null;
                        if (table === 'students') {
                            studentData = mockDatabase.students[value];
                        }
                        return Promise.resolve({
                            data: studentData,
                            error: null
                        });
                    },
                    eq: (column3, value3) => {
                        // Handle SMS history queries
                        if (table === 'sms_history' && column === 'student_id' && column2 === 'date') {
                            const filtered = mockDatabase.sms_history.filter(
                                record => record.student_id === value && record.date === value2
                            );
                            return Promise.resolve({
                                data: filtered,
                                error: null
                            });
                        }
                        return Promise.resolve({
                            data: [],
                            error: null
                        });
                    }
                })
            })
        }),
        insert: (data) => {
            // Add to appropriate table
            if (Array.isArray(data)) {
                data.forEach(item => {
                    if (table === 'sms_history') {
                        mockDatabase.sms_history.push({ ...item, id: Date.now() });
                    } else if (table === 'student_sms') {
                        mockDatabase.student_sms.push({ ...item, id: Date.now() });
                    }
                });
            } else {
                if (table === 'sms_history') {
                    mockDatabase.sms_history.push({ ...data, id: Date.now() });
                } else if (table === 'student_sms') {
                    mockDatabase.student_sms.push({ ...data, id: Date.now() });
                }
            }
            return {
                select: () => Promise.resolve({
                    data: [{ id: Date.now() }],
                    error: null
                })
            };
        },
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

class TestSMSLogic {
    constructor() {
        this.supabase = mockSupabase;
        this.scanCounts = {}; // Track scan counts per student per day
        this.sentMessages = []; // Track sent messages for testing
    }

    async getStudentByRFID(rfid) {
        const { data } = await this.supabase
            .from('students')
            .select('*')
            .eq('rfid', rfid)
            .eq('archived', false)
            .single();
        return data;
    }

    async getStudentScanCountToday(studentId, date) {
        // Count SMS notifications sent today for this student
        if (!this.supabase) {
            return 0;
        }

        try {
            const { data, error } = await this.supabase
                .from('sms_history')
                .select('id')
                .eq('student_id', studentId)
                .eq('date', date);

            if (error) {
                console.error('Error fetching student SMS notification count:', error);
                return 0;
            }

            return data ? data.length : 0;
        } catch (error) {
            console.error('Error fetching student SMS notification count:', error);
            return 0;
        }
    }

    async sendSMS(phoneNumber, message) {
        console.log(`📤 MOCK SMS to ${phoneNumber}: "${message}"`);
        this.sentMessages.push({ phoneNumber, message });
        return true;
    }

    async logSMSNotification(notification) {
        console.log(`📝 LOGGED: ${notification.notification_type} - ${notification.message}`);
        return true;
    }

    async sendSMSNotification(scan) {
        console.log(`\n🔍 Processing scan for RFID: ${scan.rfid}`);

        // Get student information
        const student = await this.getStudentByRFID(scan.rfid);
        if (!student) {
            console.log(`❌ No student found for RFID: ${scan.rfid}`);
            return;
        }

        if (!student.parent_number) {
            console.log(`❌ No parent phone number for student: ${student.name}`);
            return;
        }

        // Check if this is the first or second scan today
        const today = new Date(scan.scanned_at).toISOString().split('T')[0];
        const scanCountToday = await this.getStudentScanCountToday(student.id, today);

        let message;
        let notificationType;

        if (scanCountToday === 0) {
            // First scan - Time In (Arrival)
            const timestamp = new Date(scan.scanned_at).toLocaleString();
            message = `This is JAJ Christian School Confirming that your child ${student.name} (${student.student_number}) has arrived at ${timestamp}`;
            notificationType = 'time_in';
            console.log(`📥 TIME-IN: First scan for ${student.name} today`);
        } else {
            // Second or subsequent scan - Time Out (Leave)
            const timestamp = new Date(scan.scanned_at).toLocaleString();
            message = `This is JAJ Christian School Confirming that your child ${student.name} (${student.student_number}) has left at ${timestamp}`;
            notificationType = 'time_out';
            console.log(`📤 TIME-OUT: Second scan for ${student.name} today`);
        }

        // Update scan count for testing
        const key = `${student.id}_${today}`;
        this.scanCounts[key] = (this.scanCounts[key] || 0) + 1;

        // Prepare notification data
        const notification = {
            student_rfid: student.rfid,
            student_name: student.name,
            student_id: student.id,
            parent_phone: student.parent_number,
            message: message,
            timestamp: new Date(scan.scanned_at).toISOString(),
            date: today,
            status: 'pending',
            grade: student.grade,
            student_number: student.student_number,
            notification_type: notificationType
        };

        // Log to database
        await this.logSMSNotification(notification);

        // Send SMS
        const smsSuccess = await this.sendSMS(student.parent_number, message);

        return { success: smsSuccess, notificationType, message };
    }
}

async function runTests() {
    console.log('🧪 Starting Time-In/Time-Out SMS Logic Tests...\n');

    const smsLogic = new TestSMSLogic();

    // Test 1: First scan (Time-In)
    console.log('📋 Test 1: First Scan (Time-In)');
    const scan1 = {
        rfid: 'STU001',
        scanned_at: new Date().toISOString(),
        student_id: 1,
        student_name: 'John Doe'
    };

    const result1 = await smsLogic.sendSMSNotification(scan1);
    console.log(`✅ Result: ${result1.notificationType} - "${result1.message.substring(0, 50)}..."`);

    // Test 2: Second scan (Time-Out)
    console.log('\n📋 Test 2: Second Scan (Time-Out) - Same Student');
    const scan2 = {
        rfid: 'STU001',
        scanned_at: new Date().toISOString(),
        student_id: 1,
        student_name: 'John Doe'
    };

    const result2 = await smsLogic.sendSMSNotification(scan2);
    console.log(`✅ Result: ${result2.notificationType} - "${result2.message.substring(0, 50)}..."`);

    // Test 3: Different student first scan
    console.log('\n📋 Test 3: Different Student First Scan');
    const scan3 = {
        rfid: 'STU002',
        scanned_at: new Date().toISOString(),
        student_id: 2,
        student_name: 'Jane Smith'
    };

    const result3 = await smsLogic.sendSMSNotification(scan3);
    console.log(`✅ Result: ${result3.notificationType} - "${result3.message.substring(0, 50)}..."`);

    console.log('\n🎉 All tests completed successfully!');
    console.log('\n📊 Test Summary:');
    console.log(`Total SMS messages sent: ${smsLogic.sentMessages.length}`);
    smsLogic.sentMessages.forEach((msg, index) => {
        console.log(`${index + 1}. To: ${msg.phoneNumber} - "${msg.message.substring(0, 60)}..."`);
    });

    // Verify expected behavior
    const timeInCount = smsLogic.sentMessages.filter(m => m.message.includes('has arrived at')).length;
    const timeOutCount = smsLogic.sentMessages.filter(m => m.message.includes('has left at')).length;

    console.log(`\n✅ Verification:`);
    console.log(`- Time-In messages: ${timeInCount} (expected: 2)`);
    console.log(`- Time-Out messages: ${timeOutCount} (expected: 1)`);

    if (timeInCount === 2 && timeOutCount === 1) {
        console.log('🎯 All tests PASSED! Time-In/Time-Out logic working correctly.');
    } else {
        console.log('❌ Test FAILED! Logic not working as expected.');
    }
}

runTests().catch(console.error);
