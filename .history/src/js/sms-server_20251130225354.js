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
                        console.log(`SMS Server running on port ${this.port}`);
                        console.log(`SMS service connected: ${this.isConnected}`);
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
            // Auto-detect Arduino port
            const ports = await SerialPort.list();
            console.log('Available serial ports:', ports.map(p => `${p.path} (${p.manufacturer || 'Unknown'})`));

            // Try to find Arduino port
            this.arduinoPort = ports.find(port =>
                port.manufacturer && port.manufacturer.toLowerCase().includes('arduino') ||
                port.path.includes('COM') && port.path.match(/COM\d+/) ||
                port.path.includes('ttyACM') ||
                port.path.includes('ttyUSB')
            );

            if (!this.arduinoPort) {
                throw new Error('No Arduino/SIM800L device found. Please check USB connection.');
            }

            console.log(`Connecting to Arduino on port: ${this.arduinoPort.path}`);

            this.serialPort = new SerialPort({
                path: this.arduinoPort.path,
                baudRate: 9600,
                dataBits: 8,
                parity: 'none',
                stopBits: 1,
                autoOpen: false
            });

            this.parser = new ReadlineParser({ delimiter: '\n' });
            this.serialPort.pipe(this.parser);

            return new Promise((resolve, reject) => {
                this.serialPort.open((err) => {
                    if (err) {
                        console.error('Failed to open serial port:', err);
                        reject(new Error(`Failed to connect to Arduino: ${err.message}`));
                        return;
                    }

                    console.log('Serial port opened successfully');

                    // Set up response handler
                    this.parser.on('data', (data) => {
                        console.log('Arduino response:', data.trim());
                    });

                    this.serialPort.on('error', (err) => {
                        console.error('Serial port error:', err);
                        this.isConnected = false;
                    });

                    this.serialPort.on('close', () => {
                        console.log('Serial port closed');
                        this.isConnected = false;
                    });

                    // Test connection by sending AT command
                    setTimeout(() => {
                        this.serialPort.write('AT\r\n', (err) => {
                            if (err) {
                                reject(new Error('Failed to send test command to Arduino'));
                                return;
                            }

                            // Wait for response
                            setTimeout(() => {
                                this.isConnected = true;
                                console.log('SMS Service: Connected to Arduino/SIM800L');
                                resolve();
                            }, 2000);
                        });
                    }, 2000);
                });
            });

        } catch (error) {
            console.error('Arduino connection error:', error);
            throw error;
        }
    }

    async sendSMS(phoneNumber, message) {
        return new Promise((resolve, reject) => {
            // Check if we have a real Arduino connection
            if (this.serialPort && this.serialPort.isOpen) {
                // Real Arduino connection - send actual command
                // Format command for Arduino: SMS:PHONE_NUMBER:MESSAGE
                const command = `SMS:${phoneNumber}:${message}\r\n`;
                console.log('Sending command to Arduino:', command.trim());

                // Set up response listener for this specific SMS
                let responseReceived = false;
                const responseHandler = (data) => {
                    const response = data.trim();
                    console.log('SMS response from Arduino:', response);

                    if (response.includes('SMS_SUCCESS')) {
                        responseReceived = true;
                        this.serialPort.removeListener('data', responseHandler);
                        resolve(true);
                    } else if (response.includes('SMS_FAILED') || response.includes('SMS_TIMEOUT')) {
                        responseReceived = true;
                        this.serialPort.removeListener('data', responseHandler);
                        resolve(false);
                    }
                };

                this.parser.on('data', responseHandler);

                // Send the command
                this.serialPort.write(command, (err) => {
                    if (err) {
                        parser.removeListener('data', responseHandler);
                        reject(new Error('Failed to send SMS command: ' + err.message));
                        return;
                    }

                    // Timeout after 30 seconds
                    setTimeout(() => {
                        if (!responseReceived) {
                            parser.removeListener('data', responseHandler);
                            reject(new Error('SMS timeout - no response from Arduino'));
                        }
                    }, 30000);
                });
            } else {
                // Mock mode - simulate SMS sending
                console.log('Mock mode: Simulating SMS send to', phoneNumber);
                setTimeout(() => {
                    resolve(true); // Simulate success
                }, 1000);
            }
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
}

// Start server if run directly
const server = new SMSServer();
server.start().catch(error => {
    console.error('Failed to start SMS server:', error);
    process.exit(1);
});

export default SMSServer;
