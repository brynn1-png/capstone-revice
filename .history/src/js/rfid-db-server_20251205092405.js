// RFID Database Monitor Server
// RFID Database Monitor Server
// RFID Database Monitor Server
// Node.js server to monitor RFID scan database using Supabase and serve data to web app

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import cors from 'cors';
import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

// Supabase configuration
const SUPABASE_URL = 'https://jxdvtnvffbfbgianfjhz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4ZHZ0bnZmZmJmYmdpYW5mamh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDQzODUsImV4cCI6MjA3MjAyMDM4NX0.5Tdd_zND0GfVGJh1x_dqx9gpdO5QxVkpQp4pHviTfsY';

class RFIDDatabaseServer {
    constructor() {
        this.app = express();
        this.port = 3002;
        this.supabase = null;
        this.lastScanId = 0; // Track the last processed scan ID

        // SMS-related properties
        this.arduinoPort = null;
        this.arduinoParser = null;
        this.isArduinoConnected = false;

        this.setupMiddleware();
        this.setupRoutes();
        this.initializeSupabase();
        this.initializeArduino();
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
                    processedScans: processedScans,
                    smsService: {
                        connected: this.isArduinoConnected,
                        arduinoPort: this.arduinoPort?.path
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
                res.json({ success: true, message: 'Database connection successful' });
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
                if (result.ignored) {
                    res.json({ success: false, message: result.message });
                } else {
                    res.json({ success: true, message: 'RFID scan inserted successfully', scanId: result.insertId });
                }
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

        // SMS API endpoints
        this.app.post('/api/sms/send', async (req, res) => {
            try {
                const { phoneNumber, message } = req.body;

                if (!phoneNumber || !message) {
                    return res.status(400).json({
                        success: false,
                        error: 'phoneNumber and message are required'
                    });
                }

                console.log(`📤 SMS API request: ${phoneNumber} - "${message}"`);

                if (!this.isArduinoConnected) {
                    console.log('❌ Arduino not connected for SMS sending');
                    return res.status(503).json({
                        success: false,
                        error: 'SMS service not available - Arduino not connected'
                    });
                }

                // Send SMS via Arduino
                const smsResult = await this.sendSMS(phoneNumber, message);

                if (smsResult) {
                    console.log('✅ SMS sent successfully via API');
                    res.json({
                        success: true,
                        message: 'SMS sent successfully'
                    });
                } else {
                    console.log('❌ SMS sending failed');
                    res.status(500).json({
                        success: false,
                        error: 'SMS sending failed'
                    });
                }

            } catch (error) {
                console.error('Error in SMS API:', error);
                res.status(500).json({
                    success: false,
                    error: error.message
                });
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

            // Check if RFID is registered to a student
            const student = await this.getStudentByRFID(rfid_tag);
            if (!student) {
                console.log(`Ignoring unregistered RFID scan: ${rfid_tag}`);
                return { ignored: true, message: 'RFID not registered to any student' };
            }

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



    startMonitoring() {
        console.log('Starting RFID database monitoring...');

        // Check for new scans every second
        setInterval(async () => {
            try {
                const newScans = await this.getNewScans();
                if (newScans.length > 0) {
                    console.log(`Found ${newScans.length} new RFID scans`);

                    // Send SMS notification for each new scan
                    for (const scan of newScans) {
                        await this.sendSMSNotification(scan);
                    }
                }
            } catch (error) {
                console.error('Error during monitoring:', error);
            }
        }, 1000);
    }

    async initializeArduino() {
        try {
            console.log('🔍 Initializing Arduino connection for SMS notifications...');

            // List available ports
            const ports = await SerialPort.list();
            console.log('📋 Available ports:', ports.map(p => `${p.path}: ${p.manufacturer || 'Unknown'}`));

            // Find Arduino port - prioritize COM8 if available
            let arduinoPortInfo = ports.find(port => port.path === 'COM8');

            if (!arduinoPortInfo) {
                arduinoPortInfo = ports.find(port =>
                    port.manufacturer && port.manufacturer.toLowerCase().includes('arduino') ||
                    port.path.includes('COM') && port.path.match(/COM\d+/) ||
                    port.path.includes('ttyACM') ||
                    port.path.includes('ttyUSB')
                );
            }

            if (!arduinoPortInfo) {
                console.log('❌ No Arduino device found for SMS notifications. Available ports:', ports.map(p => p.path).join(', '));
                return;
            }

            console.log(`✅ Found Arduino on port: ${arduinoPortInfo.path} (${arduinoPortInfo.manufacturer || 'Unknown'})`);
            this.arduinoPort = arduinoPortInfo;

            // Create serial port connection
            this.serialPort = new SerialPort({
                path: arduinoPortInfo.path,
                baudRate: 9600,
                dataBits: 8,
                parity: 'none',
                stopBits: 1,
                autoOpen: false
            });

            this.arduinoParser = new ReadlineParser({ delimiter: '\n' });

            return new Promise((resolve, reject) => {
                this.serialPort.open((err) => {
                    if (err) {
                        console.log(`❌ Failed to open Arduino port: ${err.message}`);
                        reject(err);
                        return;
                    }

                    console.log('✅ Arduino serial port opened successfully');
                    this.serialPort.pipe(this.arduinoParser);

                    // Set up general response handler
                    this.arduinoParser.on('data', (data) => {
                        const response = data.trim();
                        console.log(`📥 Arduino: ${response}`);
                    });

                    this.serialPort.on('error', (err) => {
                        console.error('Arduino serial port error:', err);
                        this.isArduinoConnected = false;
                    });

                    this.serialPort.on('close', () => {
                        console.log('Arduino serial port closed');
                        this.isArduinoConnected = false;
                    });

                    // Test communication with AT command
                    console.log('📤 Sending test command: AT');
                    this.serialPort.write('AT\r\n', (err) => {
                        if (err) {
                            this.serialPort.close();
                            reject(new Error(`Failed to send command: ${err.message}`));
                            return;
                        }

                        // Wait for response and set connected
                        setTimeout(() => {
                            this.isArduinoConnected = true;
                            console.log('✅ Arduino connected and ready for SMS notifications');
                            resolve();
                        }, 2000);
                    });
                });
            });

        } catch (error) {
            console.log(`❌ Arduino initialization failed: ${error.message}`);
        }
    }

    async sendSMSNotification(scan) {
        if (!this.isArduinoConnected || !this.serialPort || !this.arduinoParser) {
            console.log('❌ Arduino not connected - cannot send SMS notification');
            return;
        }

        try {
            // Get student information from database
            const student = await this.getStudentByRFID(scan.rfid);
            if (!student) {
                console.log(`❌ No student found for RFID: ${scan.rfid}`);
                return;
            }

            // Check if student has parent phone number
            if (!student.parent_number) {
                console.log(`❌ No parent phone number for student: ${student.name}`);
                return;
            }

            // Check if attendance already exists for this student today
            const today = new Date(scan.scanned_at).toISOString().split('T')[0];
            const existingAttendance = await this.getAttendanceByStudentAndDate(student.id, today);

            if (existingAttendance) {
                console.log(`📋 Attendance already marked for ${student.name} today - skipping SMS notification`);
                return;
            }

            // Check if this is the first or second scan today for this RFID tag
            // Exclude the current scan from the count since it's already inserted
            const scanCountToday = await this.getRFIDScanCountToday(scan.rfid, today, scan.id);

            let message;
            let notificationType;

            if (scanCountToday === 0) {
                // First scan - Time In (Arrival)
                const timestamp = new Date(scan.scanned_at).toLocaleString();
                message = `This is JAJ Christian School Confirming that your child ${student.name} (${student.student_number}) has arrived at ${timestamp}`;
                notificationType = 'time_in';
                console.log(`📥 TIME-IN: First scan for ${student.name} today`);
            } else {
                // Second or subsequent scan - Time Out (Leave)
                const timestamp = new Date(scan.scanned_at).toLocaleString();
                message = `This is JAJ Christian School Confirming that your child ${student.name} (${student.student_number}) has left at ${timestamp}`;
                notificationType = 'time_out';
                console.log(`📤 TIME-OUT: Second scan for ${student.name} today`);
            }

            // Prepare notification data for database logging
            const notification = {
                student_rfid: student.rfid,
                student_name: student.name,
                student_id: student.id,
                parent_phone: student.parent_number,
                message: message,
                timestamp: new Date(scan.scanned_at).toISOString(),
                date: today,
                status: 'pending',
                grade: student.grade,
                student_number: student.student_number,
                notification_type: notificationType
            };

            console.log(`📤 Sending ${notificationType.toUpperCase()} SMS notification to ${student.parent_number} for student ${student.name}`);

            // Log to database first
            await this.logSMSNotification(notification);

            // Send SMS via Arduino
            const smsSuccess = await this.sendSMS(student.parent_number, message);

            // Update status based on SMS result
            if (smsSuccess) {
                await this.updateSMSNotificationStatus(notification, 'sent');
            } else {
                await this.updateSMSNotificationStatus(notification, 'failed', 'SMS sending failed');
            }

        } catch (error) {
            console.error('Error sending SMS notification:', error);
        }
    }

    async getStudentByRFID(rfid) {
        if (!this.supabase) {
            return null;
        }

        try {
            const { data, error } = await this.supabase
                .from('students')
                .select('*')
                .eq('rfid', rfid)
                .eq('archived', false)
                .single();

            if (error) {
                console.error('Error fetching student by RFID:', error);
                return null;
            }

            return data;
        } catch (error) {
            console.error('Error fetching student by RFID:', error);
            return null;
        }
    }

    async getRFIDScanCountToday(rfidTag, date, excludeScanId = null) {
        if (!this.supabase) {
            return 0;
        }

        try {
            // Count RFID scans for this RFID tag today, optionally excluding a specific scan ID
            let query = this.supabase
                .from('rfid_scans')
                .select('id')
                .eq('rfid_tag', rfidTag)
                .gte('scanned_at', `${date}T00:00:00.000Z`)
                .lt('scanned_at', `${date}T23:59:59.999Z`);

            if (excludeScanId) {
                query = query.neq('id', excludeScanId);
            }

            const { data, error } = await query;

            if (error) {
                console.error('Error fetching RFID scan count:', error);
                return 0;
            }

            return data ? data.length : 0;
        } catch (error) {
            console.error('Error fetching RFID scan count:', error);
            return 0;
        }
    }

    async getAttendanceByStudentAndDate(studentId, date) {
        if (!this.supabase) {
            return null;
        }

        try {
            const { data, error } = await this.supabase
                .from('rfid_scans_history')
                .select('*')
                .eq('student_id', studentId)
                .eq('date', date)
                .maybeSingle();

            if (error && error.code !== 'PGRST116') {
                console.error('getAttendanceByStudentAndDate error:', error);
            }
            return data || null;
        } catch (error) {
            console.error('Error fetching attendance by student and date:', error);
            return null;
        }
    }

    async logSMSNotification(notification) {
        if (!this.supabase) {
            console.warn('Supabase not connected - cannot log SMS notification');
            return;
        }

        try {
            // Insert into student_sms table
            const studentSmsPayload = {
                student_rfid: notification.student_rfid || null,
                student_name: notification.student_name || null,
                parent_phone: notification.parent_phone || null,
                message: notification.message || null,
                timestamp: notification.timestamp ? new Date(notification.timestamp).toISOString() : new Date().toISOString(),
                status: notification.status || 'pending'
            };

            const { data: smsData, error: smsError } = await this.supabase
                .from('student_sms')
                .insert(studentSmsPayload)
                .select('*');

            if (smsError) {
                console.error('Error inserting into student_sms:', smsError);
                throw smsError;
            }

            console.log('✅ SMS notification logged to student_sms table');

            // Insert into sms_history table
            const smsHistoryPayload = {
                student_id: notification.student_id,
                student_name: notification.student_name || null,
                grade: notification.grade || null,
                parent_phone: notification.parent_phone || null,
                message: notification.message || null,
                date: notification.date || (notification.timestamp ? new Date(notification.timestamp).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
                status: notification.status || 'pending',
                notification_type: notification.notification_type || 'time_in',
                sent_at: notification.timestamp ? new Date(notification.timestamp).toISOString() : new Date().toISOString()
            };

            const { data: historyData, error: historyError } = await this.supabase
                .from('sms_history')
                .insert(smsHistoryPayload)
                .select('*');

            if (historyError) {
                console.error('Error inserting into sms_history:', historyError);
                throw historyError;
            }

            console.log('✅ SMS notification logged to sms_history table');

        } catch (error) {
            console.error('Error logging SMS notification to database:', error);
            throw error;
        }
    }

    async updateSMSNotificationStatus(notification, status, errorMessage = null) {
        if (!this.supabase) {
            console.warn('Supabase not connected - cannot update SMS notification status');
            return;
        }

        try {
            // Update student_sms table
            const updateData = {
                status: status
            };

            if (errorMessage) {
                updateData.error_message = errorMessage;
            }

            // Find the record by matching key fields
            const { error: smsUpdateError } = await this.supabase
                .from('student_sms')
                .update(updateData)
                .eq('student_rfid', notification.student_rfid)
                .eq('timestamp', notification.timestamp)
                .eq('message', notification.message);

            if (smsUpdateError) {
                console.error('Error updating student_sms status:', smsUpdateError);
            } else {
                console.log(`✅ Updated student_sms status to ${status}`);
            }

            // Update sms_history table
            const { error: historyUpdateError } = await this.supabase
                .from('sms_history')
                .update(updateData)
                .eq('student_id', notification.student_id)
                .eq('sent_at', notification.timestamp)
                .eq('message', notification.message);

            if (historyUpdateError) {
                console.error('Error updating sms_history status:', historyUpdateError);
            } else {
                console.log(`✅ Updated sms_history status to ${status}`);
            }

        } catch (error) {
            console.error('Error updating SMS notification status:', error);
        }
    }

    async sendSMS(phoneNumber, message) {
        if (!this.isArduinoConnected || !this.serialPort || !this.arduinoParser) {
            throw new Error('Arduino not connected');
        }

        return new Promise((resolve, reject) => {
            console.log(`📤 Sending SMS to: ${phoneNumber}`);
            console.log(`📤 Message: "${message}"`);

            // Format command for Arduino: SMS:PHONE_NUMBER:MESSAGE
            const command = `SMS:${phoneNumber}:${message}\r\n`;
            console.log(`📤 Command: ${command.trim()}`);

            let smsResponseReceived = false;

            // Set up SMS response handler
            const smsResponseHandler = (data) => {
                const response = data.trim();
                console.log(`📥 SMS Response: ${response}`);

                if (response.includes('SMS_SUCCESS')) {
                    smsResponseReceived = true;
                    this.arduinoParser.removeListener('data', smsResponseHandler);
                    console.log('✅ SMS sent successfully');
                    resolve(true);
                } else if (response.includes('SMS_FAILED') || response.includes('SMS_TIMEOUT')) {
                    smsResponseReceived = true;
                    this.arduinoParser.removeListener('data', smsResponseHandler);
                    console.log('❌ SMS sending failed');
                    resolve(false);
                }
            };

            this.arduinoParser.on('data', smsResponseHandler);

            // Send the SMS command
            this.serialPort.write(command, (err) => {
                if (err) {
                    console.log(`❌ Failed to send SMS command: ${err.message}`);
                    this.arduinoParser.removeListener('data', smsResponseHandler);
                    reject(new Error(`Failed to send SMS command: ${err.message}`));
                    return;
                }

                // Timeout after 30 seconds
                setTimeout(() => {
                    if (!smsResponseReceived) {
                        console.log('⏳ SMS timeout - no response from Arduino');
                        this.arduinoParser.removeListener('data', smsResponseHandler);
                        resolve(false);
                    }
                }, 30000);
            });
        });
    }

    start() {
        this.app.listen(this.port, () => {
            console.log(`RFID Database Server running on port ${this.port}`);
            console.log('Monitoring Supabase database');
            console.log('Web app should connect to http://localhost:3001');
            console.log(`SMS notifications: ${this.isArduinoConnected ? 'Enabled' : 'Disabled (Arduino not connected)'}`);
        });
    }
}

// Start server if run directly
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Always start the server when this file is executed directly
const server = new RFIDDatabaseServer();
server.start();

export default RFIDDatabaseServer;
