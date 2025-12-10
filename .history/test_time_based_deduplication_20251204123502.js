// Test script for time-based deduplication logic in renderAttendanceHistory
// Simulates the grouping by RFID with time-based redundancy limiting

function testTimeBasedDeduplication() {
    // Sample data with multiple scans per student, some within 5 minutes
    const sampleData = [
        { rfid_tag: '12345', student_name: 'John Doe', timestamp: '2023-10-01T08:00:00Z', grade: 'Grade 1', status: 'present' },
        { rfid_tag: '12345', student_name: 'John Doe', timestamp: '2023-10-01T08:02:00Z', grade: 'Grade 1', status: 'present' }, // within 5 min, should be ignored
        { rfid_tag: '12345', student_name: 'John Doe', timestamp: '2023-10-01T08:10:00Z', grade: 'Grade 1', status: 'present' }, // after 5 min, should update
        { rfid_tag: '67890', student_name: 'Jane Smith', timestamp: '2023-10-01T09:00:00Z', grade: 'Grade 2', status: 'late' },
        { rfid_tag: '67890', student_name: 'Jane Smith', timestamp: '2023-10-01T09:03:00Z', grade: 'Grade 2', status: 'present' }, // within 5 min, should be ignored
        { rfid_tag: '11111', student_name: 'Bob Johnson', timestamp: '2023-10-01T07:30:00Z', grade: 'Grade 3', status: 'present' },
    ];

    console.log('Original data:', sampleData.length, 'records');

    // Apply time-based deduplication logic
    const TIME_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
    const groupedByRfid = {};
    sampleData.forEach(record => {
        const rfid = record.rfid_tag || record.rfid;
        if (!rfid) return;

        const timestamp = new Date(record.timestamp || record.scanned_at || 0).getTime();
        if (!groupedByRfid[rfid]) {
            // First scan for this RFID
            groupedByRfid[rfid] = { ...record, timestamp };
        } else if (timestamp - groupedByRfid[rfid].timestamp >= TIME_WINDOW_MS) {
            // Only update if at least 5 minutes have passed since the last kept scan
            groupedByRfid[rfid] = { ...record, timestamp };
        }
        // Ignore scans within the time window
    });
    const deduplicatedData = Object.values(groupedByRfid);

    console.log('Time-based deduplicated data:', deduplicatedData.length, 'records');
    console.log('Deduplicated records:');
    deduplicatedData.forEach(record => {
        console.log(`- ${record.student_name} (${record.rfid_tag}): ${new Date(record.timestamp).toISOString()}`);
    });

    // Verify expectations
    const expectedCount = 3; // 3 unique RFID tags with time-based filtering
    const johnLatest = deduplicatedData.find(r => r.rfid_tag === '12345');
    const janeLatest = deduplicatedData.find(r => r.rfid_tag === '67890');

    if (deduplicatedData.length !== expectedCount) {
        console.error(`FAIL: Expected ${expectedCount} records, got ${deduplicatedData.length}`);
        return false;
    }

    // Check that John's latest scan (08:10) is selected, ignoring the 08:02 scan
    const johnExpectedTime = new Date('2023-10-01T08:10:00Z').getTime();
    if (johnLatest.timestamp !== johnExpectedTime) {
        console.error(`FAIL: John's latest scan not selected correctly. Expected ${johnExpectedTime}, got ${johnLatest.timestamp}`);
        return false;
    }

    // Check that Jane's first scan (09:00) is kept, ignoring the 09:03 scan
    const janeExpectedTime = new Date('2023-10-01T09:00:00Z').getTime();
    if (janeLatest.timestamp !== janeExpectedTime) {
        console.error(`FAIL: Jane's scan not selected correctly. Expected ${janeExpectedTime}, got ${janeLatest.timestamp}`);
        return false;
    }

    console.log('PASS: Time-based deduplication logic works correctly');
    return true;
}

// Run the test
console.log('Running time-based deduplication tests...');
const testResult = testTimeBasedDeduplication();

if (testResult) {
    console.log('All time-based deduplication tests passed!');
} else {
    console.log('Some time-based deduplication tests failed!');
}
