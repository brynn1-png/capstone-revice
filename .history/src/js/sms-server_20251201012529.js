// SMS Server: Node.js server to handle SMS sending via Arduino SIM800L
// Provides HTTP API endpoints for SMS functionality

import express from 'express';
import cors from 'cors';
import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

class SMSServer {
    constructor(port = 3002) {
        this.app = express();
        this.port = port;
        this.isConnected = false;
        this.serialPort = null;
        this.arduinoPort = null;
        this.parser = null;
        this.arduinoParser = null; // Added for better Arduino communication
        this.setupMiddleware();
        this.setupRoutes();
    }

    setupMiddleware() {
        this.app.use(cors());
        this.app.use(express.json());
        this.app.use(express.static('src'));
    }

    setupRoutes() {
        // Test connection endpoint
        this.app.get('/api/sms/test-connection', async (req, res) => {
            try {
                // Mock test - simulate connection test
                const testResult = this.isConnected;

                res.json({
                    success: true,
                    connected: this.isConnected,
                    testPassed: testResult,
                    message: this.isConnected ? 'SMS service is connected and working' : 'SMS service is not connected'
                });
            } catch (error) {
                res.status(500).json({
                    success: false,
                    error: error.message
                });
            }
        });

        // Send SMS endpoint
        this.app.post('/api/sms/send', async (req, res) => {
            try {
                const { phoneNumber, message } = req.body;

                if (!phoneNumber || !message) {
                    return res.status(400).json({
                        success: false,
                        error: 'Phone number and message are required'
                    });
                }

                console.log(`SMS API: Sending SMS to ${phoneNumber}`);

                // Send SMS via Arduino
                const success = await this.sendSMS(phoneNumber, message);

                if (success) {
                    res.json({
                        success: true,
                        message: 'SMS sent successfully'
                    });
                } else {
                    res.status(500).json({
                        success: false,
                        error: 'SMS send failed'
                    });
                }
            } catch (error) {
                console.error('SMS API error:', error);
                res.status(500).json({
                    success: false,
                    error: error.message
                });
            }
        });

        // Connect to SMS service endpoint
        this.app.post('/api/sms/connect', async (req, res) => {
            try {
                if (this.isConnected) {
                    return res.json({
                        success: true,
                        message: 'Already connected to SMS service'
                    });
                }

                // Try to connect to Arduino via serial
                await this.connectToArduino();
                res.json({
                    success: true,
                    message: 'Successfully connected to SMS service',
                    arduinoPort: this.arduinoPort?.path
                });
            } catch (error) {
                console.log('Arduino connection failed, falling back to mock mode:', error.message);
                // Fallback to mock mode for development/testing
                this.isConnected = true;
                res.json({
                    success: true,
                    message: 'Connected in mock mode (Arduino not available)',
                    arduinoPort: null,
                    mockMode: true
                });
            }
        });

        // Disconnect from SMS service endpoint
        this.app.post('/api/sms/disconnect', (req, res) => {
            try {
                this.isConnected = false;
                res.json({
                    success: true,
                    message: 'Disconnected from SMS service'
                });
            } catch (error) {
                res.status(500).json({
                    success: false,
                    error: error.message
                });
            }
        });

        // Get SMS service status
        this.app.get('/api/sms/status', (req, res) => {
            res.json({
                success: true,
                connected: this.isConnected,
                arduinoPort: this.arduinoPort?.path
            });
        });

        // Health check
        this.app.get('/api/health', (req, res) => {
            res.json({
                success: true,
                status: 'running',
                smsService: {
                    connected: this.isConnected,
                    arduinoPort: null
                }
            });
        });
    }

    async start() {
        try {
            // Start the HTTP server
            return new Promise((resolve, reject) => {
                try {
                    this.server = this.app.listen(this.port, () => {
                        console.log(`📡 SMS Server running on port ${this.port}`);
                        console.log(`🔗 SMS service connected: ${this.isConnected}`);
                        console.log(`🎭 Mock mode available: ${!this.serialPort ? 'YES' : 'NO (Arduino available)'}`);
                        resolve();
                    });

                    this.server.on('error', (error) => {
                        console.error('Server error:', error);
                        reject(error);
                    });
                } catch (error) {
                    console.error('Failed to start HTTP server:', error);
                    reject(error);
                }
            });
        } catch (error) {
            console.error('Failed to start SMS server:', error);
            throw error;
        }
    }

    async connectToArduino() {
        try {
            console.log('🔍 Connecting to Arduino...');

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
                throw new Error('No Arduino device found. Available ports: ' + ports.map(p => p.path).join(', '));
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
                        reject(new Error(`Failed to open port: ${err.message}`));
                        return;
                    }

                    console.log('✅ Serial port opened successfully');
                    this.serialPort.pipe(this.arduinoParser);

                    // Set up general response handler
                    this.arduinoParser.on('data', (data) => {
                        const response = data.trim();
                        console.log(`📥 Arduino: ${response}`);
                    });

                    this.serialPort.on('error', (err) => {
                        console.error('Serial port error:', err);
                        this.isConnected = false;
                    });

                    this.serialPort.on('close', () => {
                        console.log('Serial port closed');
                        this.isConnected = false;
                    });

                    // Test communication with AT command
                    console.log('📤 Sending test command: AT');
                    this.serialPort.write('AT\r\n', (err) => {
                        if (err) {
                            this.serialPort.close();
                            reject(new Error(`Failed to send command: ${err.message}`));
                            return;
                        }

                        // Wait for response and set connected - keep connection open
                        setTimeout(() => {
                            this.isConnected = true;
                            console.log('✅ Arduino connected and ready - keeping connection open');
                            resolve();
                        }, 2000);
                    });
                });
            });

        } catch (error) {
            console.log(`❌ Arduino connection failed: ${error.message}`);
            throw error;
        }
    }

    async sendSMS(phoneNumber, message) {
        // Check if we're in mock mode (no Arduino connected)
        if (!this.serialPort || !this.arduinoParser) {
            console.log(`📤 MOCK MODE: Simulating SMS to ${phoneNumber}`);
            console.log(`📤 Message: "${message}"`);

            // Simulate SMS sending delay
            await new Promise(resolve => setTimeout(resolve, 2000));

            // Simulate success/failure randomly for testing
            const success = Math.random() > 0.3; // 70% success rate
            console.log(success ? '✅ MOCK: SMS sent successfully' : '❌ MOCK: SMS sending failed');

            return success;
        }

        if (!this.isConnected) {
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
                console.log(`📥 Arduino SMS Response: ${response}`);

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

    async stop() {
        if (this.serialPort && this.serialPort.isOpen) {
            this.serialPort.close();
        }
        if (this.server) {
            this.server.close();
        }
        // Note: Express server shutdown would need additional handling in production
    }

    // Graceful shutdown
    gracefulShutdown() {
        console.log('\n🛑 Shutting down SMS server...');
        this.stop();
        process.exit(0);
    }
}

// Start server if run directly
const server = new SMSServer();
server.start().catch(error => {
    console.error('Failed to start SMS server:', error);
    process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', () => {
    server.gracefulShutdown();
});

export default SMSServer;
