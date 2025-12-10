import fetch from 'node-fetch';

async function testSMSChange() {
    try {
        // Insert a test scan - use a known RFID from the database
        const response = await fetch('http://localhost:3002/api/rfid/insert-scan', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                rfid_tag: '1234567890', // Use a test RFID
                scanned_at: new Date().toISOString()
            })
        });

        const result = await response.json();
        console.log('Insert scan result:', result);

        if (result.success) {
            console.log('Test scan inserted. Check for SMS notification.');
        } else {
            console.log('Failed to insert scan:', result.error);
        }
    } catch (error) {
        console.error('Error testing SMS change:', error);
    }
}

testSMSChange();
