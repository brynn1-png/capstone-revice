// Unit test for clearAllRfidScans function
// Run with: node test_clear_function.js

// Mock Supabase client with state tracking
const mockDatabase = {
    rfid_scans: [
        { id: 1, rfid_tag: 'STU001', processed: false },
        { id: 2, rfid_tag: 'STU002', processed: true },
        { id: 3, rfid_tag: 'STU003', processed: false }
    ],
    student_sms: [
        { id: 1, message: 'Test SMS 1' },
        { id: 2, message: 'Test SMS 2' },
        { id: 3, message: 'Test SMS 3' }
    ]
};

const mockSupabase = {
    from: (table) => ({
        select: (columns) => ({
            count: (countType) => ({
                head: (head) => ({
                    eq: (column, value) => {
                        // Count records based on table and condition
                        let count = 0;
                        if (table === 'rfid_scans') {
                            if (column === 'processed' && value === true) {
                                count = mockDatabase.rfid_scans.filter(r => r.processed === true).length;
                            } else {
                                count = mockDatabase.rfid_scans.length;
                            }
                        } else if (table === 'student_sms') {
                            count = mockDatabase.student_sms.length;
                        }
                        return Promise.resolve({ count, error: null });
                    }
                })
            })
        }),
        delete: () => ({
            neq: (column, value) => {
                // Simulate deleting all records
                if (table === 'rfid_scans') {
                    const deletedCount = mockDatabase.rfid_scans.length;
                    mockDatabase.rfid_scans = [];
                    return Promise.resolve({ error: null });
                } else if (table === 'student_sms') {
                    const deletedCount = mockDatabase.student_sms.length;
                    mockDatabase.student_sms = [];
                    return Promise.resolve({ error: null });
                }
                return Promise.resolve({ error: null });
            }
        })
    })
};

// Mock getSupabaseClient function
function getSupabaseClient() {
    return mockSupabase;
}

// Import the function logic (simplified version for testing)
async function clearAllRfidScans() {
    const supabase = getSupabaseClient();
    if (!supabase) {
        console.warn('Supabase client not available for clearing RFID scans and SMS');
        return { success: false, message: 'Database not available' };
    }

    try {
        console.log('Starting to clear all RFID scans and SMS...');

        // Count all scans before deletion
        const { count: rfidCount, error: rfidCountError } = await supabase
            .from('rfid_scans')
            .select('*', { count: 'exact', head: true });

        if (rfidCountError) {
            console.error('Error counting RFID scans:', rfidCountError);
            return { success: false, message: 'Failed to count RFID scans' };
        }

        // Count all SMS before deletion
        const { count: smsCount, error: smsCountError } = await supabase
            .from('student_sms')
            .select('*', { count: 'exact', head: true });

        if (smsCountError) {
            console.error('Error counting SMS:', smsCountError);
            return { success: false, message: 'Failed to count SMS' };
        }

        if (rfidCount === 0 && smsCount === 0) {
            console.log('No RFID scans or SMS to clear');
            return { success: true, message: 'No scans or SMS to clear', deleted: 0 };
        }

        console.log(`Found ${rfidCount} RFID scans and ${smsCount} SMS to clear`);

        let deletedRfid = 0;
        let deletedSms = 0;

        // Delete all RFID scans
        if (rfidCount > 0) {
            const { error: rfidDeleteError } = await supabase
                .from('rfid_scans')
                .delete()
                .neq('id', 0); // Delete all records (id != 0 will match all since id is auto-increment)

            if (rfidDeleteError) {
                console.error('Error clearing all RFID scans:', rfidDeleteError);
                return { success: false, message: 'Failed to clear all RFID scans' };
            }
            deletedRfid = rfidCount;
        }

        // Delete all SMS
        if (smsCount > 0) {
            const { error: smsDeleteError } = await supabase
                .from('student_sms')
                .delete()
                .neq('id', 0); // Delete all records

            if (smsDeleteError) {
                console.error('Error clearing all SMS:', smsDeleteError);
                return { success: false, message: 'Failed to clear all SMS' };
            }
            deletedSms = smsCount;
        }

        const result = {
            success: true,
            message: `Successfully cleared ${deletedRfid} RFID scans and ${deletedSms} SMS`,
            deleted: deletedRfid + deletedSms
        };

        console.log('RFID scan and SMS clearing completed:', result);
        return result;

    } catch (error) {
        console.error('Error in clearAllRfidScans:', error);
        return { success: false, message: error.message };
    }
}

async function runTests() {
    console.log('🧪 Testing clearAllRfidScans function...\n');

    console.log('📊 Initial state:');
    console.log(`- RFID scans: ${mockDatabase.rfid_scans.length} records`);
    console.log(`- SMS records: ${mockDatabase.student_sms.length} records`);

    // Test 1: Clear all data
    console.log('\n📋 Test 1: Clear all RFID scans and SMS');
    const result = await clearAllRfidScans();

    console.log('✅ Result:', result);

    // Verify results
    console.log('\n📊 Final state:');
    console.log(`- RFID scans: ${mockDatabase.rfid_scans.length} records`);
    console.log(`- SMS records: ${mockDatabase.student_sms.length} records`);

    // Test assertions
    const success = result.success &&
                   result.deleted === 6 && // 3 RFID + 3 SMS
                   mockDatabase.rfid_scans.length === 0 &&
                   mockDatabase.student_sms.length === 0;

    if (success) {
        console.log('\n🎯 Test PASSED! clearAllRfidScans function working correctly.');
        console.log(`- Successfully cleared ${result.deleted} total records`);
        console.log('- Both RFID scans and SMS tables emptied');
    } else {
        console.log('\n❌ Test FAILED!');
        console.log('- Expected: success=true, deleted=6, both tables empty');
        console.log(`- Actual: success=${result.success}, deleted=${result.deleted}`);
    }

    // Test 2: Clear empty tables
    console.log('\n📋 Test 2: Clear already empty tables');
    const result2 = await clearAllRfidScans();
    console.log('✅ Result:', result2);

    if (result2.success && result2.deleted === 0) {
        console.log('🎯 Test PASSED! Empty table handling works correctly.');
    } else {
        console.log('❌ Test FAILED! Empty table handling not working.');
    }
}

runTests().catch(console.error);
