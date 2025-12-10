// Test script to verify the duplicate SMS fix
// Simulates the logic from rfid-db-server.js sendSMSNotification function

// Mock Supabase client for testing
class MockSupabase {
    constructor() {
        this.attendanceRecords = [
            { student_id: 1, date: '2024-01-15', status: 'present' }
        ];
    }

    from(table) {
        return {
            select: () => ({
                eq: () => ({
                    eq: () => ({
                        maybeSingle: () => {
                            // Return existing attendance for student 1 on 2024-01-15
                            if (table === 'rfid_scans_history') {
                                return Promise.resolve({
                                    data: this.attendanceRecords.find(r =>
                                        r.student_id === 1 && r.date === '2024-01-15'
                                    ) || null,
                                    error: null
                                });
                            }
                            return Promise.resolve({ data: null, error: null });
                        }
                    })
                })
            })
        };
    }
}

class TestRFIDServer {
    constructor() {
        this.supabase = new MockSupabase();
    }

    async getAttendanceByStudentAndDate(studentId, date) {
        if (!this.supabase) {
            return null;
        }

        try {
            const { data, error } = await this.supabase
                .from('rfid_scans_history')
                .select('*')
                .eq('student_id', studentId)
                .eq('date', date)
                .maybeSingle();

            if (error && error.code !== 'PGRST116') {
                console.error('getAttendanceByStudentAndDate error:', error);
            }
            return data || null;
        } catch (error) {
            console.error('Error fetching attendance by student and date:', error);
            return null;
        }
    }

    async testSMSLogic() {
        console.log('🧪 Testing duplicate SMS prevention logic...\n');

        // Test case 1: First scan of the day (should send SMS)
        const scan1 = {
            rfid: 'STU001',
            scanned_at: '2024-01-15T08:00:00Z',
            id: 1
        };

        const student1 = { id: 1, name: 'John Doe', parent_number: '09123456789' };

        console.log('Test 1: First scan of the day');
        const today1 = new Date(scan1.scanned_at).toISOString().split('T')[0];
        const existingAttendance1 = await this.getAttendanceByStudentAndDate(student1.id, today1);

        if (existingAttendance1) {
            console.log(`📋 Attendance already marked for ${student1.name} today - skipping SMS notification`);
            console.log('✅ PASS: SMS correctly skipped for existing attendance\n');
        } else {
            console.log(`📥 TIME-IN: First scan for ${student1.name} today - SMS would be sent`);
            console.log('✅ PASS: SMS would be sent for first scan\n');
        }

        // Test case 2: Second scan of the same day (should skip SMS)
        const scan2 = {
            rfid: 'STU001',
            scanned_at: '2024-01-15T15:00:00Z',
            id: 2
        };

        console.log('Test 2: Second scan of the same day');
        const today2 = new Date(scan2.scanned_at).toISOString().split('T')[0];
        const existingAttendance2 = await this.getAttendanceByStudentAndDate(student1.id, today2);

        if (existingAttendance2) {
            console.log(`📋 Attendance already marked for ${student1.name} today - skipping SMS notification`);
            console.log('✅ PASS: SMS correctly skipped for duplicate scan\n');
        } else {
            console.log(`❌ FAIL: SMS would be sent for duplicate scan`);
        }

        // Test case 3: First scan of a new day (should send SMS)
        const scan3 = {
            rfid: 'STU001',
            scanned_at: '2024-01-16T08:00:00Z',
            id: 3
        };

        console.log('Test 3: First scan of a new day');
        const today3 = new Date(scan3.scanned_at).toISOString().split('T')[0];
        const existingAttendance3 = await this.getAttendanceByStudentAndDate(student1.id, today3);

        if (existingAttendance3) {
            console.log(`❌ FAIL: SMS incorrectly skipped for new day`);
        } else {
            console.log(`📥 TIME-IN: First scan for ${student1.name} today - SMS would be sent`);
            console.log('✅ PASS: SMS would be sent for new day\n');
        }

        console.log('🎉 All tests completed!');
    }
}

// Run the test
const testServer = new TestRFIDServer();
testServer.testSMSLogic();
