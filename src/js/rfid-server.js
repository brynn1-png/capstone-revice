// RFID File Monitor Server
// Node.js server to monitor RFID scan file and serve data to web app

import express from 'express';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class RFIDFileServer {
    constructor() {
        this.app = express();
        this.port = 3003;
        this.scanFile = './rfid_scans.txt';
        this.lastModified = null;
        this.processedScans = new Set();

        this.setupMiddleware();
        this.setupRoutes();
        this.startFileMonitoring();
    }

    setupMiddleware() {
        this.app.use(cors());
        this.app.use(express.json());
        this.app.use(express.static(path.join(__dirname, '../')));
    }

    setupRoutes() {
        // Get recent scans
        this.app.get('/api/rfid/scans', (req, res) => {
            try {
                const scans = this.readNewScans();
                res.json({ success: true, scans });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Clear processed scans
        this.app.post('/api/rfid/clear', (req, res) => {
            this.processedScans.clear();
            res.json({ success: true, message: 'Processed scans cleared' });
        });

        // Update scan file path
        this.app.post('/api/rfid/config', (req, res) => {
            const { scanFile } = req.body;
            if (scanFile) {
                this.scanFile = scanFile;
                res.json({ success: true, message: 'Scan file updated' });
            } else {
                res.status(400).json({ success: false, error: 'Scan file path required' });
            }
        });

        // Health check
        this.app.get('/api/health', (req, res) => {
            res.json({
                success: true,
                status: 'running',
                scanFile: this.scanFile,
                processedScans: this.processedScans.size
            });
        });

        // Insert new RFID scan (accept client-supplied timestamp)
        this.app.post('/api/rfid/insert-scan', (req, res) => {
            try {
                const { rfid_tag, scanned_at } = req.body;

                if (!rfid_tag) {
                    return res.status(400).json({ success: false, error: 'rfid_tag is required' });
                }

                // Normalize scanned_at if provided, otherwise use server time
                let normalized = new Date().toISOString();
                let timestampSource = 'server';
                if (scanned_at) {
                    const parsed = new Date(scanned_at);
                    if (!isNaN(parsed.getTime())) {
                        normalized = parsed.toISOString();
                        timestampSource = 'client';
                    } else {
                        console.warn('insert-scan (file server): invalid scanned_at provided, using server time:', scanned_at);
                    }
                }

                console.log(`insert-scan (file server): using ${timestampSource} timestamp -> ${normalized}`);

                // Append to file with normalized timestamp (one JSON per line)
                const entry = JSON.stringify({ rfid: rfid_tag, timestamp: normalized });
                fs.appendFileSync(this.scanFile, entry + '\n', 'utf8');
                // Mark as processed to avoid re-reading if necessary
                this.processedScans.add(rfid_tag + '|' + normalized);

                res.json({ success: true, message: 'Scan written to file', entry });
            } catch (err) {
                console.error('Error in insert-scan (file server):', err);
                res.status(500).json({ success: false, error: err.message });
            }
        });
    }

    startFileMonitoring() {
        console.log(`Monitoring RFID scan file: ${this.scanFile}`);

        // Check if file exists, create if not
        if (!fs.existsSync(this.scanFile)) {
            fs.writeFileSync(this.scanFile, '', 'utf8');
            console.log('Created RFID scan file');
        }

        // Monitor file for changes
        setInterval(() => {
            this.checkFileForChanges();
        }, 1000); // Check every second
    }

    checkFileForChanges() {
        try {
            const stats = fs.statSync(this.scanFile);
            const modified = stats.mtime.getTime();

            if (this.lastModified === null || modified > this.lastModified) {
                this.lastModified = modified;
                // File has been modified, check for new scans
                const newScans = this.readNewScans();
                if (newScans.length > 0) {
                    console.log(`Found ${newScans.length} new RFID scans`);
                }
            }
        } catch (error) {
            console.error('Error checking file:', error);
        }
    }

    readNewScans() {
        try {
            if (!fs.existsSync(this.scanFile)) {
                return [];
            }

            const content = fs.readFileSync(this.scanFile, 'utf8');
            const lines = content.split('\n').filter(line => line.trim());

            const newScans = [];

            for (const line of lines) {
                const text = line.trim();
                if (!text) continue;

                // Support two formats: plain RFID per line, or JSON lines
                // written by the insert endpoint ({ rfid, timestamp }).
                let record = null;
                try {
                    record = JSON.parse(text);
                } catch (e) {
                    // not JSON, treat the line as a plain RFID string
                    record = { rfid: text, timestamp: null };
                }

                const key = record.rfid + '|' + (record.timestamp || '');
                if (!this.processedScans.has(key)) {
                    // Normalize timestamp into ISO/Z string
                    let isoTs = new Date().toISOString();
                    if (record.timestamp) {
                        try {
                            const parsed = new Date(record.timestamp);
                            if (!isNaN(parsed.getTime())) isoTs = parsed.toISOString();
                        } catch (e) {
                            console.warn('Failed to parse timestamp in scan file line:', record.timestamp, e);
                        }
                    }

                    newScans.push({
                        rfid: record.rfid,
                        scanned_at: isoTs,
                        timestamp: isoTs
                    });
                    this.processedScans.add(key);
                }
            }

            return newScans;
        } catch (error) {
            console.error('Error reading scan file:', error);
            return [];
        }
    }

    start() {
        this.app.listen(this.port, () => {
            console.log(`RFID File Server running on port ${this.port}`);
            console.log(`Monitoring file: ${this.scanFile}`);
            console.log('Web app should connect to http://localhost:3001');
        });
    }
}

// Start server if run directly
if (import.meta.url === `file://${process.argv[1]}`) {
    const server = new RFIDFileServer();
    server.start();
}

export default RFIDFileServer;
