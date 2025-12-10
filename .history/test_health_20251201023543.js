const fetch = require('node-fetch');

async function testHealth() {
    try {
        console.log('Testing server health...');
        const response = await fetch('http://localhost:3002/api/health');
        const data = await response.json();
        console.log('Health response:', data);
        console.log('✅ Server is responding');
    } catch (error) {
        console.log('❌ Health test failed:', error.message);
    }
}

testHealth();
