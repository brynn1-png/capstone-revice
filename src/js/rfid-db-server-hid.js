/**
 * RFID Database Server with Yanzeo SR3308 USB HID Integration
 * 
 * This is an ALTERNATIVE version to rfid-db-server.js that uses direct USB HID
 * communication instead of file monitoring. Use either this OR the file-based version,
 * not both simultaneously.
 * 
 * To use this version:
 * 1. Run: npm install node-hid
 * 2. Update package.json "start" script to use this file:
 *    "start": "node src/js/rfid-db-server-hid.js"
 * 3. Comment out or remove keyboard listener if running
 */

const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
const YanzeoSR3308Reader = require('./yanzeo-sr3308-hid');

// Supabase configuration
const SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

class RFIDDatabaseServerHID {
    constructor() {
        this.app = express();
        this.port = 3001;
        this.supabase = null;
        this.lastScanId = 0;
        
        // USB HID Reader
        this.rfidReader = null;
        this.readerConnected = false;
        this.scanStats = {
            totalScans: 0,
            successfulScans: 0,
            failedScans: 0
        };

        this.setupMiddleware();
        this.setupRoutes();
        this.initializeSupabase();
        this.initializeRFIDReader();
    }

    setupMiddleware() {
        this.app.use(cors());
        this.app.use(express.json());
        this.app.use(express.static('src'));
    }

    setupRoutes() {
        // Get recent scans
        this.app.get('/api/rfid/scans', async (req, res) => {
            try {
                const scans = await this.getNewScans();
                res.json({ success: true, scans });
            } catch (error) {
                console.error('Error fetching scans:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Clear processed scans
        this.app.post('/api/rfid/clear', async (req, res) => {
            try {
                this.lastScanId = await this.getLatestScanId();
                res.json({ success: true, message: 'Processed scans cleared' });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Health check - includes USB HID reader status
        this.app.get('/api/health', async (req, res) => {
            try {
                const connectionStatus = this.supabase ? 'connected' : 'disconnected';
                const latestScanId = await this.getLatestScanId();
                const processedScans = Math.max(0, latestScanId - this.lastScanId);

                res.json({
                    success: true,
                    status: 'running',
                    database: 'Supabase',
                    connection: connectionStatus,
                    latestScanId: latestScanId,
                    processedScans: processedScans,
                    rfid: {
                        reader: 'Yanzeo SR3308',
                        connected: this.readerConnected,
                        interface: 'USB HID (Direct)',
                        stats: this.scanStats
                    }
                });
            } catch (error) {
                res.status(500).json({
                    success: false,
                    status: 'error',
                    error: error.message
                });
            }
        });

        // Test database connection
        this.app.get('/api/rfid/test', async (req, res) => {
            try {
                await this.testConnection();
                res.json({ 
                    success: true, 
                    message: 'Database connection successful',
                    rfidReader: this.readerConnected ? 'Connected' : 'Not connected'
                });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Insert new RFID scan
        this.app.post('/api/rfid/insert-scan', async (req, res) => {
            try {
                const { rfid_tag, student_id, student_name, student_number, grade, scanned_at } = req.body;

                if (!rfid_tag) {
                    return res.status(400).json({ success: false, error: 'rfid_tag is required' });
                }

                let normalizedScannedAt = scanned_at;
                if (!scanned_at) {
                    normalizedScannedAt = new Date().toISOString();
                }

                const scanData = {
                    rfid_tag: rfid_tag,
                    scanned_at: normalizedScannedAt,
                    student_id: student_id || null,
                    student_name: student_name || null,
                    student_number: student_number || null,
                    grade: grade || null
                };

                const result = await this.insertRFIDScan(scanData);
                res.json({ success: true, message: 'RFID scan inserted successfully', scanId: result.insertId });
            } catch (error) {
                console.error('Error inserting RFID scan:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Get RFID reader status
        this.app.get('/api/rfid/reader-status', (req, res) => {
            const status = this.rfidReader ? this.rfidReader.getStatus() : { isConnected: false };
            res.json({
                success: true,
                reader: 'Yanzeo SR3308',
                connected: this.readerConnected,
                status: status,
                stats: this.scanStats
            });
        });

        // List available USB devices (for debugging)
        this.app.get('/api/rfid/list-devices', (req, res) => {
            try {
                const HID = require('node-hid');
                const devices = HID.devices();
                res.json({
                    success: true,
                    devices: devices.map(d => ({
                        manufacturer: d.manufacturer,
                        product: d.product,
                        vendorId: d.vendorId,
                        productId: d.productId,
                        path: d.path
                    }))
                });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Reconnect to reader
        this.app.post('/api/rfid/reconnect', async (req, res) => {
            try {
                console.log('[Server] Attempting to reconnect to RFID reader...');
                
                if (this.rfidReader) {
                    this.rfidReader.disconnect();
                }
                
                this.initializeRFIDReader();
                
                // Give it a moment to connect
                await new Promise(resolve => setTimeout(resolve, 500));
                
                res.json({
                    success: true,
                    message: 'Reconnection attempt completed',
                    connected: this.readerConnected
                });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });
    }

    /**
     * Initialize USB HID RFID Reader
     */
    initializeRFIDReader() {
        try {
            console.log('\n[Server] Initializing Yanzeo SR3308 RFID Reader...');
            
            this.rfidReader = new YanzeoSR3308Reader({
                vendorId: 0x07B8,
                productId: 0x0B15,
                enableLogging: true,
                tagLength: 8,
                parseMode: 'auto'
            });

            // Handle successful scans
            this.rfidReader.on('scan', async (rfidTag) => {
                console.log(`\n[Server] ✓ RFID Tag Scanned: ${rfidTag}`);
                this.scanStats.totalScans++;

                try {
                    // Look up student by RFID tag and insert scan
                    const student = await this.getStudentByRFID(rfidTag);
                    
                    const scanData = {
                        rfid_tag: rfidTag,
                        scanned_at: new Date().toISOString(),
                        student_id: student?.id || null,
                        student_name: student?.name || null,
                        student_number: student?.student_number || null,
                        grade: student?.grade || null
                    };

                    const result = await this.insertRFIDScan(scanData);
                    this.scanStats.successfulScans++;
                    console.log(`[Server] ✓ Scan inserted with ID: ${result.insertId}`);
                    
                } catch (error) {
                    this.scanStats.failedScans++;
                    console.error('[Server] Error processing scan:', error.message);
                }
            });

            // Handle errors
            this.rfidReader.on('error', (error) => {
                console.error('[Server] Reader error:', error.message);
                this.readerConnected = false;
            });

            // Attempt connection
            const connected = this.rfidReader.connect();
            this.readerConnected = connected;

            if (connected) {
                console.log('[Server] ✓ RFID Reader initialized successfully\n');
            } else {
                console.log('[Server] ✗ Failed to connect to RFID reader. Check USB connection.\n');
            }

        } catch (error) {
            console.error('[Server] Failed to initialize RFID reader:', error.message);
            this.readerConnected = false;
        }
    }

    /**
     * Initialize Supabase connection
     */
    async initializeSupabase() {
        try {
            console.log('[Server] Connecting to Supabase...');
            this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            
            // Test connection
            const { error } = await this.supabase.from('rfid_scans').select('count', { count: 'exact' });
            
            if (error) throw error;
            console.log('[Server] ✓ Supabase connected\n');
        } catch (error) {
            console.error('[Server] Supabase connection failed:', error.message);
            console.log('[Server] The server will continue but scans may not be saved to database.\n');
        }
    }

    /**
     * Get student by RFID tag
     */
    async getStudentByRFID(rfidTag) {
        if (!this.supabase) return null;

        try {
            const { data, error } = await this.supabase
                .from('rfid_scans')
                .select('student_id, student_name, student_number, grade')
                .eq('rfid_tag', rfidTag)
                .limit(1)
                .single();

            if (error) {
                console.warn(`[Server] Student not found for RFID: ${rfidTag}`);
                return null;
            }

            return data;
        } catch (error) {
            console.error('[Server] Error looking up student:', error.message);
            return null;
        }
    }

    /**
     * Insert RFID scan into database
     */
    async insertRFIDScan(scanData) {
        if (!this.supabase) {
            return { insertId: null };
        }

        const { data, error } = await this.supabase
            .from('rfid_scans')
            .insert([scanData])
            .select('id');

        if (error) throw error;
        return { insertId: data?.[0]?.id };
    }

    /**
     * Get new scans since last fetch
     */
    async getNewScans() {
        if (!this.supabase) return [];

        const latestId = await this.getLatestScanId();
        
        const { data, error } = await this.supabase
            .from('rfid_scans')
            .select('*')
            .gt('id', this.lastScanId)
            .order('id', { ascending: true });

        if (error) throw error;
        
        if (data && data.length > 0) {
            this.lastScanId = latestId;
        }

        return data || [];
    }

    /**
     * Get the latest scan ID
     */
    async getLatestScanId() {
        if (!this.supabase) return 0;

        const { data, error } = await this.supabase
            .from('rfid_scans')
            .select('id')
            .order('id', { ascending: false })
            .limit(1)
            .single();

        if (error) return this.lastScanId;
        return data?.id || 0;
    }

    /**
     * Test database connection
     */
    async testConnection() {
        if (!this.supabase) throw new Error('Supabase not initialized');

        const { error } = await this.supabase
            .from('rfid_scans')
            .select('count', { count: 'exact' });

        if (error) throw error;
    }

    /**
     * Start the server
     */
    start() {
        this.app.listen(this.port, () => {
            console.log(`\n${'='.repeat(60)}`);
            console.log(`RFID Attendance System - USB HID Mode`);
            console.log(`${'='.repeat(60)}`);
            console.log(`Server running on http://localhost:${this.port}`);
            console.log(`RFID Reader: ${this.readerConnected ? '✓ Connected' : '✗ Not Connected'}`);
            console.log(`Database: Supabase`);
            console.log(`${'='.repeat(60)}\n`);
        });
    }

    /**
     * Graceful shutdown
     */
    shutdown() {
        if (this.rfidReader) {
            this.rfidReader.disconnect();
        }
        console.log('[Server] Shutting down...');
        process.exit(0);
    }
}

// Start server
const server = new RFIDDatabaseServerHID();
server.start();

// Handle shutdown signals
process.on('SIGINT', () => server.shutdown());
process.on('SIGTERM', () => server.shutdown());

module.exports = RFIDDatabaseServerHID;
