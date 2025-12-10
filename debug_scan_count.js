
// Debug script to check RFID scan count logic
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function debugScanCount() {
    const rfidTag = '06381030';
    const today = '2025-12-05';

    console.log(`Checking scan count for RFID ${rfidTag} on ${today}`);

    try {
        // Query similar to getRFIDScanCountToday method
        const { data, error } = await supabase
            .from('rfid_scans')
            .select('id, rfid_tag, scanned_at')
            .eq('rfid_tag', rfidTag)
            .gte('scanned_at', `${today}T00:00:00.000Z`)
            .lt('scanned_at', `${today}T23:59:59.999Z`)
            .order('scanned_at', { ascending: true });

        if (error) {
            console.error('Error:', error);
            return;
        }

        console.log(`Found ${data.length} scans:`);
        data.forEach((scan, index) => {
            console.log(`${index + 1}. ID: ${scan.id}, Time: ${scan.scanned_at}`);
        });

        // Test the count logic for each scan (excluding itself)
        for (const scan of data) {
            const excludeQuery = await supabase
                .from('rfid_scans')
                .select('id')
                .eq('rfid_tag', rfidTag)
                .gte('scanned_at', `${today}T00:00:00.000Z`)
                .lt('scanned_at', `${today}T23:59:59.999Z`)
                .neq('id', scan.id);

            const count = excludeQuery.data ? excludeQuery.data.length : 0;
            console.log(`For scan ID ${scan.id}, count excluding itself: ${count} (should be ${data.indexOf(scan)})`);
        }

    } catch (error) {
        console.error('Debug error:', error);
    }
}

debugScanCount().catch(console.error);
