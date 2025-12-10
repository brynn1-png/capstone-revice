// RFID Database Monitor Server
// RFID Database Monitor Server
// RFID Database Monitor Server
// Node.js server to monitor RFID scan database using Supabase and serve data to web app

const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// Supabase configuration
const SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

class RFIDDatabaseServer {
    constructor() {
        this.app = express();
        this.port = 3002;
        this.supabase = null;
        this.lastScanId = 0; // Track the last processed scan ID
        this.arduinoPort = null;
        this.arduinoParser = null;
        // Manual Arduino port configuration for Windows (change this to your Arduino COM port)
        this.manualArduinoPort = process.env.ARDUINO_PORT || 'COM8'; // Change to your actual COM port

        this.setupMiddleware();
        this.setupRoutes();
        this.setupArduinoConnection();
        this.initializeSupabase();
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

        // Health check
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
                    processedScans: processedScans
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
                res.json({ success: true, message: 'Database connection successful' });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Test Arduino connectivity
        this.app.get('/api/arduino/ping', async (req, res) => {
            try {
                await this.pingArduino();
                res.json({ success: true, message: 'Arduino ping successful' });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Check Arduino port availability
        this.app.get('/api/arduino/check-port', async (req, res) => {
            try {
                const ports = await SerialPort.list();
                const arduinoPort = ports.find(port =>
                    port.manufacturer && port.manufacturer.toLowerCase().includes('arduino') ||
                    port.path.includes('COM') && port.path.match(/COM\d+/)
                );

                if (arduinoPort) {
                    res.json({
                        success: true,
                        available: true,
                        port: arduinoPort.path,
                        manufacturer: arduinoPort.manufacturer || 'Unknown'
                    });
                } else {
                    res.json({ success: true, available: false });
                }
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Connect to Arduino
        this.app.post('/api/arduino/connect', async (req, res) => {
            try {
                if (this.arduinoPort && this.arduinoPort.isOpen) {
                    return res.json({ success: true, message: 'Already connected' });
                }

                await this.setupArduinoConnection();
                res.json({ success: true, message: 'Arduino connection initiated' });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Disconnect from Arduino
        this.app.post('/api/arduino/disconnect', async (req, res) => {
            try {
                if (this.arduinoPort && this.arduinoPort.isOpen) {
                    this.arduinoPort.close();
                    res.json({ success: true, message: 'Arduino disconnected' });
                } else {
                    res.json({ success: true, message: 'Already disconnected' });
                }
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Send test SMS
        this.app.post('/api/arduino/test-sms', async (req, res) => {
            try {
                await this.sendSMSViaArduino('+639158345176', 'Test SMS from Arduino Testing Interface');
                res.json({ success: true, message: 'Test SMS sent successfully' });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Send custom SMS
        this.app.post('/api/arduino/send-sms', async (req, res) => {
            try {
                const { phoneNumber, message } = req.body;

                if (!phoneNumber || !message) {
                    return res.status(400).json({ success: false, error: 'Phone number and message are required' });
                }

                await this.sendSMSViaArduino(phoneNumber, message);
                res.json({ success: true, message: 'SMS sent successfully' });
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

                // Use client-supplied scanned_at timestamp (sidebar clock is authoritative)
                let normalizedScannedAt = scanned_at;
                if (!scanned_at) {
                    console.warn('insert-scan: no scanned_at provided, this should not happen with synchronized timestamps');
                    normalizedScannedAt = new Date().toISOString();
                }

                console.log(`insert-scan: using client timestamp -> ${normalizedScannedAt}`);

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

        // Get RFID archive history
        this.app.post('/api/rfid-archive-history', async (req, res) => {
            try {
                const { startDate, endDate } = req.body;

                if (!startDate || !endDate) {
                    return res.status(400).json({ success: false, error: 'startDate and endDate are required' });
                }

                if (!this.supabase) {
                    console.warn('Database not connected, returning empty array for RFID archive history');
                    return res.json([]);
                }

                const { data, error } = await this.supabase
                    .from('rfid_scans_archive')
                    .select('id, rfid_tag, scanned_at, student_id, student_name, student_number, grade, archived_at, processed')
                    .gte('scanned_at', startDate)
                    .lte('scanned_at', endDate)
                    .order('scanned_at', { ascending: false });

                if (error) {
                    console.error('Error fetching RFID archive history:', error);
                    return res.json([]);
                }

                res.json(data || []);
            } catch (error) {
                console.error('Error fetching RFID archive history:', error);
                // Return empty array instead of error to prevent client crashes
                res.json([]);
            }
        });

        // Students API endpoints
        this.app.get('/api/students', async (req, res) => {
            try {
                if (!this.supabase) {
                    return res.status(500).json({ success: false, error: 'Database not connected' });
                }

                const { data, error } = await this.supabase
                    .from('students')
                    .select('*')
                    .eq('archived', false)
                    .order('name', { ascending: true });

                if (error) {
                    console.error('Error fetching students:', error);
                    return res.status(500).json({ success: false, error: error.message });
                }

                res.json(data || []);
            } catch (error) {
                console.error('Error fetching students:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        this.app.get('/api/students/archived', async (req, res) => {
            try {
                if (!this.supabase) {
                    return res.status(500).json({ success: false, error: 'Database not connected' });
                }

                const { data, error } = await this.supabase
                    .from('students')
                    .select('*')
                    .eq('archived', true)
                    .order('name', { ascending: true });

                if (error) {
                    console.error('Error fetching archived students:', error);
                    return res.status(500).json({ success: false, error: error.message });
                }

                res.json(data || []);
            } catch (error) {
                console.error('Error fetching archived students:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        this.app.post('/api/students', async (req, res) => {
            try {
                if (!this.supabase) {
                    return res.status(500).json({ success: false, error: 'Database not connected' });
                }

                const { student_number, name, parent_name, parent_number, grade, rfid, photo } = req.body;

                const { data, error } = await this.supabase
                    .from('students')
                    .insert([{
                        student_number,
                        name,
                        parent_name,
                        parent_number,
                        grade,
                        rfid,
                        avatars: photo || null,
                        archived: false
                    }])
                    .select('*');

                if (error) {
                    console.error('Error adding student:', error);
                    return res.status(500).json({ success: false, error: error.message });
                }

                res.json({ success: true, student: data[0] });
            } catch (error) {
                console.error('Error adding student:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        this.app.put('/api/students/:id', async (req, res) => {
            try {
                if (!this.supabase) {
                    return res.status(500).json({ success: false, error: 'Database not connected' });
                }

                const { id } = req.params;
                const updates = req.body;

                const { data, error } = await this.supabase
                    .from('students')
                    .update(updates)
                    .eq('id', id)
                    .select('*');

                if (error) {
                    console.error('Error updating student:', error);
                    return res.status(500).json({ success: false, error: error.message });
                }

                res.json({ success: true, student: data[0] });
            } catch (error) {
                console.error('Error updating student:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        this.app.delete('/api/students/:id', async (req, res) => {
            try {
                if (!this.supabase) {
                    return res.status(500).json({ success: false, error: 'Database not connected' });
                }

                const { id } = req.params;

                const { data, error } = await this.supabase
                    .from('students')
                    .update({ archived: true, archived_at: new Date().toISOString() })
                    .eq('id', id)
                    .select('*');

                if (error) {
                    console.error('Error archiving student:', error);
                    return res.status(500).json({ success: false, error: error.message });
                }

                res.json({ success: true, message: 'Student archived successfully' });
            } catch (error) {
                console.error('Error archiving student:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Attendance API endpoints
        this.app.get('/api/attendance', async (req, res) => {
            try {
                if (!this.supabase) {
                    return res.status(500).json({ success: false, error: 'Database not connected' });
                }

                const { data, error } = await this.supabase
                    .from('rfid_scans_history')
                    .select('*')
                    .order('date', { ascending: false });

                if (error) {
                    console.error('Error fetching attendance:', error);
                    return res.status(500).json({ success: false, error: error.message });
                }

                res.json(data || []);
            } catch (error) {
                console.error('Error fetching attendance:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });

        this.app.post('/api/attendance', async (req, res) => {
            try {
                if (!this.supabase) {
                    return res.status(500).json({ success: false, error: 'Database not connected' });
                }

                const { uid } = req.body;

                if (!uid) {
                    return res.status(400).json({ success: false, error: 'uid is required' });
                }

                // Insert as RFID scan
                const scanData = {
                    rfid_tag: uid,
                    scanned_at: new Date().toISOString()
                };

                const result = await this.insertRFIDScan(scanData);
                res.json({ success: true, message: 'RFID scan inserted successfully', scanId: result.insertId });
            } catch (error) {
                console.error('Error inserting RFID scan:', error);
                res.status(500).json({ success: false, error: error.message });
            }
        });


    }

    async initializeSupabase() {
        try {
            this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            console.log('Connected to Supabase database');

            // Get the latest scan ID to start monitoring from
            this.lastScanId = await this.getLatestScanId();
            console.log(`Starting monitoring from scan ID: ${this.lastScanId}`);

            // Start monitoring for new scans
            this.startMonitoring();

        } catch (error) {
            console.error('Supabase connection failed:', error);
            this.supabase = null;
        }
    }

    async testConnection() {
        if (!this.supabase) {
            throw new Error('No Supabase connection');
        }

        // Test connection by trying to select from rfid_scans table
        const { data, error } = await this.supabase
            .from('rfid_scans')
            .select('rfid_tag')
            .limit(1);

        if (error) {
            throw error;
        }
    }

    async getLatestScanId() {
        if (!this.supabase) {
            return 0;
        }

        try {
            // Query for the latest scan ID in your RFID scans table
            const { data, error } = await this.supabase
                .from('rfid_scans')
                .select('id')
                .order('id', { ascending: false })
                .limit(1);

            if (error) {
                console.error('Error getting latest scan ID:', error);
                return 0;
            }

            return data && data.length > 0 ? data[0].id : 0;
        } catch (error) {
            console.error('Error getting latest scan ID:', error);
            return 0;
        }
    }

    async insertRFIDScan(scanData) {
        if (!this.supabase) {
            throw new Error('No Supabase connection');
        }

        try {
            const { rfid_tag, scanned_at, student_id, student_name, student_number, grade } = scanData;

            // Insert into rfid_scans
            const { data, error } = await this.supabase
                .from('rfid_scans')
                .insert([{
                    rfid_tag: rfid_tag,
                    scanned_at: scanned_at,
                    student_id: student_id,
                    student_name: student_name,
                    student_number: student_number,
                    grade: grade
                }])
                .select('*');

            if (error) {
                throw error;
            }

            console.log(`RFID scan inserted: ${rfid_tag}, ID: ${data[0].id}`);
            return { insertId: data[0].id };
        } catch (error) {
            console.error('Error inserting RFID scan:', error);
            throw error;
        }
    }

    async getNewScans() {
        if (!this.supabase) {
            return [];
        }

        try {
            // Query for new scans since last processed ID
            const { data, error } = await this.supabase
                .from('rfid_scans')
                .select('id, rfid_tag, scanned_at, student_id, student_name, student_number, grade')
                .gt('id', this.lastScanId)
                .order('id', { ascending: true });

            if (error) {
                console.error('Error fetching new scans:', error);
                return [];
            }

            const newScans = (data || []).map(row => {
                // Normalize scanned_at to an ISO UTC string
                let isoTs = new Date().toISOString();
                if (row.scanned_at) {
                    try {
                        if (row.scanned_at instanceof Date) {
                            isoTs = row.scanned_at.toISOString();
                        } else if (typeof row.scanned_at === 'string') {
                            const s = row.scanned_at.trim();
                            if (s.includes('T')) {
                                // Already looks like ISO; ensure it ends with Z
                                isoTs = s.endsWith('Z') ? s : s + 'Z';
                            } else {
                                // Convert space-separated format to ISO and assume UTC
                                isoTs = s.replace(' ', 'T') + 'Z';
                            }
                        } else {
                            // Fallback: try Date parsing
                            const parsed = new Date(row.scanned_at);
                            if (!isNaN(parsed.getTime())) isoTs = parsed.toISOString();
                        }
                    } catch (e) {
                        console.warn('Failed to normalize scanned_at from DB row:', row.scanned_at, e);
                    }
                }

                return {
                    id: row.id,
                    rfid: row.rfid_tag || row.rfid,
                    scanned_at: isoTs,
                    timestamp: isoTs,
                    student_id: row.student_id,
                    student_name: row.student_name,
                    student_number: row.student_number,
                    grade: row.grade
                };
            });

            // Update last processed ID
            if (newScans.length > 0) {
                this.lastScanId = Math.max(...newScans.map(scan => scan.id));
            }

            return newScans;
        } catch (error) {
            console.error('Error fetching new scans:', error);
            return [];
        }
    }

    setupArduinoConnection() {
        // List all available serial ports first
        SerialPort.list().then(ports => {
            console.log('Available serial ports:');
            ports.forEach(port => {
                console.log(`- ${port.path}: ${port.manufacturer || 'Unknown'} (${port.productId || 'N/A'})`);
            });

            // Try to find Arduino port (may need manual configuration on Windows)
            let arduinoPort = ports.find(port =>
                port.manufacturer && port.manufacturer.includes('Arduino')
            );

            // If auto-detection fails, try common Arduino port patterns
            if (!arduinoPort) {
                arduinoPort = ports.find(port =>
                    port.path.includes('COM') && port.path.match(/COM\d+/)
                );
                if (arduinoPort) {
                    console.log('Using COM port as fallback:', arduinoPort.path);
                }
            }

            if (arduinoPort) {
                console.log('Connecting to Arduino on port:', arduinoPort.path);

                this.arduinoPort = new SerialPort({
                    path: arduinoPort.path,
                    baudRate: 9600,
                    autoOpen: false // Don't auto-open to handle errors better
                });

                this.arduinoParser = this.arduinoPort.pipe(new ReadlineParser({ delimiter: '\n' }));

                this.arduinoParser.on('data', (data) => {
                    console.log('Arduino response:', data.toString().trim());
                });

                // Open the port manually
                this.arduinoPort.open((err) => {
                    if (err) {
                        console.error('Failed to open Arduino port:', err.message);
                        return;
                    }
                    console.log('Successfully connected to Arduino SMS Gateway on', arduinoPort.path);
                });

                this.arduinoPort.on('error', (err) => {
                    console.error('Arduino connection error:', err.message);
                });

                this.arduinoPort.on('close', () => {
                    console.log('Arduino port closed');
                });
            } else {
                console.warn('No Arduino found via auto-detection. Trying manual port:', this.manualArduinoPort);

                // Try manual port configuration
                this.arduinoPort = new SerialPort({
                    path: this.manualArduinoPort,
                    baudRate: 9600,
                    autoOpen: false
                });

                this.arduinoParser = this.arduinoPort.pipe(new ReadlineParser({ delimiter: '\n' }));

                this.arduinoParser.on('data', (data) => {
                    console.log('Arduino response:', data.toString().trim());
                });

                this.arduinoPort.open((err) => {
                    if (err) {
                        console.error('Failed to open manual Arduino port', this.manualArduinoPort, ':', err.message);
                        console.error('Available ports listed above. Please set ARDUINO_PORT environment variable or update manualArduinoPort in the code.');
                        return;
                    }
                    console.log('Successfully connected to Arduino SMS Gateway on manual port:', this.manualArduinoPort);
                });

                this.arduinoPort.on('error', (err) => {
                    console.error('Arduino connection error:', err.message);
                });

                this.arduinoPort.on('close', () => {
                    console.log('Arduino port closed');
                });
            }
        }).catch(err => {
            console.error('Error listing serial ports:', err);
        });
    }

    // Add method to ping Arduino for connectivity test
    pingArduino() {
        return new Promise((resolve, reject) => {
            if (!this.arduinoPort || !this.arduinoPort.isOpen) {
                reject(new Error('Arduino port not available'));
                return;
            }

            const pingCommand = 'PING\n';
            console.log('Sending ping to Arduino');

            const pingHandler = (data) => {
                const response = data.toString().trim();
                console.log('Arduino ping response:', response);
                if (response === 'PONG') {
                    this.arduinoParser.removeListener('data', pingHandler);
                    resolve();
                }
            };

            this.arduinoParser.on('data', pingHandler);

            this.arduinoPort.write(pingCommand, (err) => {
                if (err) {
                    this.arduinoParser.removeListener('data', pingHandler);
                    reject(err);
                }
            });

            // Timeout after 5 seconds
            setTimeout(() => {
                this.arduinoParser.removeListener('data', pingHandler);
                reject(new Error('Arduino ping timeout'));
            }, 5000);
        });
    }

    // Add method to send SMS via Arduino
    sendSMSViaArduino(phoneNumber, message) {
        return new Promise((resolve, reject) => {
            console.log('sendSMSViaArduino called with:', phoneNumber, message.substring(0, 20) + '...');

            if (!this.arduinoPort) {
                console.error('No arduinoPort object found');
                reject(new Error('Arduino port not initialized'));
                return;
            }

            if (!this.arduinoPort.isOpen) {
                console.error('Arduino port is not open. Port state:', this.arduinoPort.isOpen);
                reject(new Error('Arduino port not open'));
                return;
            }

            // Additional debugging: check if we can write to the port
            console.log('Arduino port is open, proceeding with SMS send');

            const command = `SMS:${phoneNumber}:${message}\n`;
            console.log('Sending command to Arduino:', command.trim());

            // Set up response handler
            let timeoutId;
            const responseHandler = (data) => {
                const response = data.toString().trim();
                console.log('Arduino SMS response received:', response);

                if (response === 'SMS_SUCCESS') {
                    console.log('SMS_SUCCESS received from Arduino');
                    this.arduinoParser.removeListener('data', responseHandler);
                    if (timeoutId) clearTimeout(timeoutId);
                    resolve();
                } else if (response === 'SMS_FAILED') {
                    console.log('SMS_FAILED received from Arduino');
                    this.arduinoParser.removeListener('data', responseHandler);
                    if (timeoutId) clearTimeout(timeoutId);
                    reject(new Error('SMS sending failed'));
                } else if (response === 'SMS_TIMEOUT') {
                    console.log('SMS_TIMEOUT received from Arduino');
                    this.arduinoParser.removeListener('data', responseHandler);
                    if (timeoutId) clearTimeout(timeoutId);
                    reject(new Error('SMS sending timeout - no response from SIM800L'));
                } else {
                    // Log unexpected responses for debugging
                    console.log('Unexpected Arduino response:', response);
                }
            };

            // Listen for Arduino response
            console.log('Setting up Arduino response listener');
            this.arduinoParser.on('data', responseHandler);

            // Also log all Arduino responses for debugging
            const debugHandler = (data) => {
                const response = data.toString().trim();
                console.log('Arduino response:', response);

                // Log SIM800L responses that come through Arduino
                if (response.startsWith('SIM800L:')) {
                    console.log('SIM800L module response:', response.substring(8));
                }
            };
            this.arduinoParser.on('data', debugHandler);

            // Send the command
            this.arduinoPort.write(command, (err) => {
                if (err) {
                    console.error('Error writing to Arduino port:', err);
                    this.arduinoParser.removeListener('data', responseHandler);
                    this.arduinoParser.removeListener('data', debugHandler);
                    reject(err);
                } else {
                    console.log('Command sent to Arduino successfully');
                }
            });

            // Timeout after 30 seconds (increased from 15 to allow more time for SIM800L)
            timeoutId = setTimeout(() => {
                console.log('SMS sending timeout - removing listener');
                this.arduinoParser.removeListener('data', responseHandler);
                this.arduinoParser.removeListener('data', debugHandler);
                reject(new Error('SMS sending timeout'));
            }, 30000);
        });
    }

    startMonitoring() {
        console.log('Starting RFID database monitoring...');

        // Check for new scans every second
        setInterval(async () => {
            try {
                const newScans = await this.getNewScans();
                if (newScans.length > 0) {
                    console.log(`Found ${newScans.length} new RFID scans`);
                }
            } catch (error) {
                console.error('Error during monitoring:', error);
            }
        }, 1000);
    }

    start() {
        this.app.listen(this.port, () => {
            console.log(`RFID Database Server running on port ${this.port}`);
            console.log('Monitoring Supabase database');
            console.log('Web app should connect to http://localhost:3001');
        });
    }
}

// Start server if run directly
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

if (import.meta.url === `file://${process.argv[1]}`) {
    const server = new RFIDDatabaseServer();
    server.start();
}

export default RFIDDatabaseServer;
