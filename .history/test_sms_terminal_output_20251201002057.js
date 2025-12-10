import ApiService from './src/js/api.js';
import RFIDMonitor from './src/js/rfid-monitor.js';

// Set up Supabase credentials
window.SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
window.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

// Initialize Supabase client
import { createClient } from '@supabase/supabase-js';
window.supabaseClient = createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

// Mock systemClock for Node.js
const mockSystemClock = {
    now: () => new Date(),
    timestamp: () => Date.now(),
    today: () => new Date().toISOString().split('T')[0],
    unixTimestamp: () => Math.floor(Date.now() / 1000)
};

// Mock localStorage for Node.js
global.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {}
};

async function testSMSTerminalOutput(rfidTag) {
    console.log(`\n🚀 Testing Enhanced SMS Terminal Output for RFID: ${rfidTag}`);
    console.log(`⏰ Test started at: ${new Date().toISOString()}\n`);

    try {
        // Step 1: Find student by RFID
        console.log(`🔍 Step 1: Looking up student by RFID: ${rfidTag}`);
        const { data: student, error } = await ApiService.getStudentByRfid(rfidTag);

        if (error || !student) {
            console.log(`❌ No student found for RFID: ${rfidTag}`);
            return;
        }

        console.log(`✅ Student found: ${student.name} (Grade: ${student.grade})`);

        // Step 2: Create RFIDMonitor instance and test SMS notification
        console.log(`\n📱 Step 2: Testing SMS notification with enhanced terminal output`);

        const monitor = new RFIDMonitor();
        const scanTime = new Date();

        // This will trigger the enhanced sendScanNotification method with detailed terminal output
        await monitor.sendScanNotification(student, 'time-in', scanTime);

        console.log(`\n🎉 Test completed successfully!`);
        console.log(`📊 Check the terminal output above to see the detailed SMS command processing logs.`);

    } catch (error) {
        console.error('❌ Error during test:', error);
    }
}

// Test with the RFID tag provided by the user
testSMSTerminalOutput('06692483');
