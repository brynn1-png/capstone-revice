// Test script for deduplication logic in renderAttendanceHistory
// Simulates the grouping by RFID and keeping latest scan

function testDeduplication() {
    // Sample data with multiple scans per student
    const sampleData = [
        { rfid_tag: '12345', student_name: 'John Doe', timestamp: '2023-10-01T08:00:00Z', grade: 'Grade 1', status: 'present' },
        { rfid_tag: '12345', student_name: 'John Doe', timestamp: '2023-10-01T08:30:00Z', grade: 'Grade 1', status: 'present' }, // later scan
        { rfid_tag: '67890', student_name: 'Jane Smith', timestamp: '2023-10-01T09:00:00Z', grade: 'Grade 2', status: 'late' },
        { rfid_tag: '67890', student_name: 'Jane Smith', timestamp: '2023-10-01T08:45:00Z', grade: 'Grade 2', status: 'present' }, // earlier scan
        { rfid_tag: '11111', student_name: 'Bob Johnson', timestamp: '2023-10-01T07:30:00Z', grade: 'Grade 3', status: 'present' },
    ];

    console.log('Original data:', sampleData.length, 'records');

    // Apply deduplication logic: keep only the latest scan per RFID per day
    const groupedByRfidAndDate = {};
    sampleData.forEach(record => {
        const rfid = record.rfid_tag || record.rfid;
        if (!rfid) return;

        const timestamp = new Date(record.timestamp || record.scanned_at || 0);
        const dateKey = timestamp.toISOString().split('T')[0]; // YYYY-MM-DD
        const key = `${rfid}_${dateKey}`;

        if (!groupedByRfidAndDate[key] || timestamp > new Date(groupedByRfidAndDate[key].timestamp)) {
            // Keep the latest scan for this RFID on this date
            groupedByRfidAndDate[key] = { ...record, timestamp: timestamp.getTime() };
        }
    });
    const deduplicatedData = Object.values(groupedByRfidAndDate);

    console.log('Deduplicated data:', deduplicatedData.length, 'records');
    console.log('Deduplicated records:');
    deduplicatedData.forEach(record => {
        console.log(`- ${record.student_name} (${record.rfid_tag}): ${record.timestamp}`);
    });

    // Verify expectations
    const expectedCount = 3; // 3 unique RFID tags
    const johnLatest = deduplicatedData.find(r => r.rfid_tag === '12345');
    const janeLatest = deduplicatedData.find(r => r.rfid_tag === '67890');

    if (deduplicatedData.length !== expectedCount) {
        console.error(`FAIL: Expected ${expectedCount} records, got ${deduplicatedData.length}`);
        return false;
    }

    // Check that John's latest scan (08:30) is selected over earlier (08:00)
    const johnExpectedTime = new Date('2023-10-01T08:30:00Z').getTime();
    if (johnLatest.timestamp !== johnExpectedTime) {
        console.error(`FAIL: John's latest scan not selected correctly. Expected ${johnExpectedTime}, got ${johnLatest.timestamp}`);
        return false;
    }

    // Check that Jane's latest scan (09:00) is selected over earlier (08:45)
    const janeExpectedTime = new Date('2023-10-01T09:00:00Z').getTime();
    if (janeLatest.timestamp !== janeExpectedTime) {
        console.error(`FAIL: Jane's latest scan not selected correctly. Expected ${janeExpectedTime}, got ${janeLatest.timestamp}`);
        return false;
    }

    console.log('PASS: Deduplication logic works correctly');
    return true;
}

// Test filtering with deduplication
function testFilteringWithDeduplication() {
    const sampleData = [
        { rfid_tag: '12345', student_name: 'John Doe', timestamp: '2023-10-01T08:00:00Z', grade: 'Grade 1', status: 'present' },
        { rfid_tag: '12345', student_name: 'John Doe', timestamp: '2023-10-01T08:30:00Z', grade: 'Grade 1', status: 'present' },
        { rfid_tag: '67890', student_name: 'Jane Smith', timestamp: '2023-10-01T09:00:00Z', grade: 'Grade 2', status: 'late' },
        { rfid_tag: '67890', student_name: 'Jane Smith', timestamp: '2023-10-01T08:45:00Z', grade: 'Grade 2', status: 'present' },
        { rfid_tag: '11111', student_name: 'Bob Johnson', timestamp: '2023-10-01T07:30:00Z', grade: 'Grade 3', status: 'present' },
    ];

    // Filter by grade
    let filteredData = sampleData.filter(record => record.grade === 'Grade 1');

    // Apply deduplication
    const groupedByRfid = {};
    filteredData.forEach(record => {
        const rfid = record.rfid_tag || record.rfid;
        if (!rfid) return;

        const timestamp = new Date(record.timestamp || record.scanned_at || 0).getTime();
        if (!groupedByRfid[rfid] || timestamp > groupedByRfid[rfid].timestamp) {
            groupedByRfid[rfid] = { ...record, timestamp };
        }
    });
    const deduplicatedData = Object.values(groupedByRfid);

    console.log('Filtered by Grade 1 and deduplicated:', deduplicatedData.length, 'records');
    if (deduplicatedData.length === 1 && deduplicatedData[0].rfid_tag === '12345') {
        console.log('PASS: Filtering with deduplication works correctly');
        return true;
    } else {
        console.error('FAIL: Filtering with deduplication failed');
        return false;
    }
}

// Run tests
console.log('Running deduplication tests...');
const test1 = testDeduplication();
const test2 = testFilteringWithDeduplication();

if (test1 && test2) {
    console.log('All tests passed!');
} else {
    console.log('Some tests failed!');
}
