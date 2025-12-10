const fetch = require('node-fetch');

async function testServer() {
    try {
        console.log('Testing RFID server connection...');
        const response = await fetch('http://localhost:3002/api/health');
        const data = await response.json();
        console.log('Server response:', data);
        console.log('✅ Server is running and responding');
    } catch (error) {
        console.log('❌ Server test failed:', error.message);
    }
}

testServer();
