async function testSMSSending() {
    const baseUrl = 'http://localhost:3002';

    console.log('📱 Testing SMS Sending Functionality...\n');

    try {
        // Step 1: Check server status
        console.log('1️⃣ Checking SMS server status...');
        const statusResponse = await fetch(`${baseUrl}/api/sms/status`);
        const statusData = await statusResponse.json();
        console.log('   Server status:', statusData);
        console.log('');

        // Step 2: Connect to SMS service
        console.log('2️⃣ Connecting to SMS service...');
        const connectResponse = await fetch(`${baseUrl}/api/sms/connect`, {
            method: 'POST'
        });
        const connectData = await connectResponse.json();
        console.log('   Connection result:', connectData);
        console.log('');

        // Wait a moment for connection to establish
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Step 3: Test SMS sending (using a test phone number)
        console.log('3️⃣ Testing SMS sending...');
        const testPhoneNumber = '+639123456789'; // Replace with actual test number
        const testMessage = 'Test SMS from RFID Attendance System';

        console.log(`   Sending to: ${testPhoneNumber}`);
        console.log(`   Message: "${testMessage}"`);

        const smsResponse = await fetch(`${baseUrl}/api/sms/send`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                phoneNumber: testPhoneNumber,
                message: testMessage
            })
        });

        const smsData = await smsResponse.json();
        console.log('   SMS send result:', smsData);
        console.log('');

        // Step 4: Final status check
        console.log('4️⃣ Final status check...');
        const finalStatusResponse = await fetch(`${baseUrl}/api/sms/status`);
        const finalStatusData = await finalStatusResponse.json();
        console.log('   Final status:', finalStatusData);

    } catch (error) {
        console.log(`❌ Test failed: ${error.message}`);
        console.log('💡 Make sure the SMS server is running: npm run start-sms');
    }
}

// Run the test
testSMSSending().then(() => {
    console.log('\n✅ SMS sending test completed');
}).catch((error) => {
    console.log(`💥 SMS test failed: ${error.message}`);
});
