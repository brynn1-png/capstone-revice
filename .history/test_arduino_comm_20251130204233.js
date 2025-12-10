import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import express from 'express';
import cors from 'cors';

// Global variables for server mode
let arduinoPort = null;
let arduinoParser = null;
let isArduinoConnected = false;
let serverPort = null;

async function sendSMS(port, parser, phoneNumber, message) {
    return new Promise((resolve) => {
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
                parser.removeListener('data', smsResponseHandler);
                console.log('✅ SMS sent successfully');
                resolve(true);
            } else if (response.includes('SMS_FAILED') || response.includes('SMS_TIMEOUT')) {
                smsResponseReceived = true;
                parser.removeListener('data', smsResponseHandler);
                console.log('❌ SMS sending failed');
                resolve(false);
            }
        };

        parser.on('data', smsResponseHandler);

        // Send the SMS command
        port.write(command, (err) => {
            if (err) {
                console.log(`❌ Failed to send SMS command: ${err.message}`);
                parser.removeListener('data', smsResponseHandler);
                resolve(false);
                return;
            }

            // Timeout after 30 seconds
            setTimeout(() => {
                if (!smsResponseReceived) {
                    console.log('⏳ SMS timeout - no response from Arduino');
                    parser.removeListener('data', smsResponseHandler);
                    resolve(false);
                }
            }, 30000);
        });
    });
}

async function testArduinoCommunication(phoneNumber = null, message = null) {
    console.log('🔍 Testing Arduino Communication...\n');

    try {
        // List available ports
        const ports = await SerialPort.list();
        console.log('📋 Available serial ports:');
        ports.forEach(port => {
            console.log(`  - ${port.path}: ${port.manufacturer || 'Unknown'} (${port.productId || 'N/A'})`);
        });
        console.log('');

        // Find Arduino port
        const arduinoPort = ports.find(port =>
            port.manufacturer && port.manufacturer.toLowerCase().includes('arduino') ||
            port.path.includes('COM') && port.path.match(/COM\d+/) ||
            port.path.includes('ttyACM') ||
            port.path.includes('ttyUSB')
        );

        if (!arduinoPort) {
            console.log('❌ No Arduino device found!');
            console.log('💡 Make sure:');
            console.log('   - Arduino is connected via USB');
            console.log('   - Arduino firmware is uploaded');
            console.log('   - USB drivers are installed');
            return;
        }

        console.log(`✅ Found Arduino on port: ${arduinoPort.path}`);
        console.log('🔌 Attempting to connect...\n');

        // Try to connect to Arduino
        const port = new SerialPort({
            path: arduinoPort.path,
            baudRate: 9600,
            dataBits: 8,
            parity: 'none',
            stopBits: 1,
            autoOpen: false
        });

        const parser = new ReadlineParser({ delimiter: '\n' });

        return new Promise((resolve) => {
            port.open((err) => {
                if (err) {
                    console.log(`❌ Failed to open port: ${err.message}`);
                    resolve();
                    return;
                }

                console.log('✅ Serial port opened successfully');
                port.pipe(parser);

                // Set up response handler
                parser.on('data', (data) => {
                    const response = data.trim();
                    console.log(`📥 Arduino: ${response}`);
                });

                // Test communication with AT command
                console.log('📤 Sending test command: AT');
                port.write('AT\r\n', (err) => {
                    if (err) {
                        console.log(`❌ Failed to send command: ${err.message}`);
                        port.close();
                        resolve();
                        return;
                    }

                    console.log('⏳ Waiting for response...\n');

                    // Wait for AT response or timeout
                    setTimeout(async () => {
                        console.log('✅ Communication test completed');

                        // If phone number and message provided, send SMS
                        if (phoneNumber && message) {
                            console.log('\n📱 Sending SMS...');
                            await sendSMS(port, parser, phoneNumber, message);
                        }

                        port.close();
                        resolve();
                    }, 3000);
                });
            });
        });

    } catch (error) {
        console.log(`❌ Error during testing: ${error.message}`);
    }
}

// Server mode functions
async function connectToArduino() {
    try {
        console.log('🔍 Connecting to Arduino...');

        // List available ports
        const ports = await SerialPort.list();

        // Find Arduino port
        const arduinoPortInfo = ports.find(port =>
            port.manufacturer && port.manufacturer.toLowerCase().includes('arduino') ||
            port.path.includes('COM') && port.path.match(/COM\d+/) ||
            port.path.includes('ttyACM') ||
            port.path.includes('ttyUSB')
        );

        if (!arduinoPortInfo) {
            throw new Error('No Arduino device found');
        }

        console.log(`✅ Found Arduino on port: ${arduinoPortInfo.path}`);

        // Create serial port connection
        arduinoPort = new SerialPort({
            path: arduinoPortInfo.path,
            baudRate: 9600,
            dataBits: 8,
            parity: 'none',
            stopBits: 1,
            autoOpen: false
        });

        arduinoParser = new ReadlineParser({ delimiter: '\n' });

        return new Promise((resolve, reject) => {
            arduinoPort.open((err) => {
                if (err) {
                    reject(new Error(`Failed to open port: ${err.message}`));
                    return;
                }

                console.log('✅ Serial port opened successfully');
                arduinoPort.pipe(arduinoParser);

                // Set up general response handler
                arduinoParser.on('data', (data) => {
                    const response = data.trim();
                    console.log(`📥 Arduino: ${response}`);
                });

                // Test communication with AT command
                console.log('📤 Sending test command: AT');
                arduinoPort.write('AT\r\n', (err) => {
                    if (err) {
                        arduinoPort.close();
                        reject(new Error(`Failed to send command: ${err.message}`));
                        return;
                    }

                    // Wait for response
                    setTimeout(() => {
                        isArduinoConnected = true;
                        console.log('✅ Arduino connected and ready');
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

async function sendSMSViaServer(phoneNumber, message) {
    if (!isArduinoConnected || !arduinoPort || !arduinoParser) {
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
                arduinoParser.removeListener('data', smsResponseHandler);
                console.log('✅ SMS sent successfully');
                resolve(true);
            } else if (response.includes('SMS_FAILED') || response.includes('SMS_TIMEOUT')) {
                smsResponseReceived = true;
                arduinoParser.removeListener('data', smsResponseHandler);
                console.log('❌ SMS sending failed');
                resolve(false);
            }
        };

        arduinoParser.on('data', smsResponseHandler);

        // Send the SMS command
        arduinoPort.write(command, (err) => {
            if (err) {
                console.log(`❌ Failed to send SMS command: ${err.message}`);
                arduinoParser.removeListener('data', smsResponseHandler);
                reject(new Error(`Failed to send SMS command: ${err.message}`));
                return;
            }

            // Timeout after 30 seconds
            setTimeout(() => {
                if (!smsResponseReceived) {
                    console.log('⏳ SMS timeout - no response from Arduino');
                    arduinoParser.removeListener('data', smsResponseHandler);
                    resolve(false);
                }
            }, 30000);
        });
    });
}

function startServer() {
    const app = express();
    app.use(cors());
    app.use(express.json());

    // Serve static files from the project root
    app.use(express.static('.'));

    // Health check endpoint
    app.get('/api/health', (req, res) => {
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    // Get Arduino connection status
    app.get('/api/sms/status', (req, res) => {
        res.json({
            success: true,
            connected: isArduinoConnected,
            timestamp: new Date().toISOString()
        });
    });

    // Connect to Arduino
    app.post('/api/sms/connect', async (req, res) => {
        try {
            if (isArduinoConnected) {
                res.json({
                    success: true,
                    message: 'Already connected to Arduino',
                    connected: true
                });
                return;
            }

            await connectToArduino();
            res.json({
                success: true,
                message: 'Connected to Arduino successfully',
                connected: true
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message,
                connected: false
            });
        }
    });

    // Send SMS
    app.post('/api/sms/send', async (req, res) => {
        try {
            const { phoneNumber, message } = req.body;

            if (!phoneNumber || !message) {
                res.status(400).json({
                    success: false,
                    error: 'Phone number and message are required'
                });
                return;
            }

            if (!phoneNumber.startsWith('+')) {
                res.status(400).json({
                    success: false,
                    error: 'Phone number must start with +'
                });
                return;
            }

            if (!isArduinoConnected) {
                res.status(500).json({
                    success: false,
                    error: 'Arduino not connected'
                });
                return;
            }

            const smsResult = await sendSMSViaServer(phoneNumber, message);

            if (smsResult) {
                res.json({
                    success: true,
                    message: 'SMS sent successfully'
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'SMS sending failed'
                });
            }
        } catch (error) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    });

    const PORT = 3003;
    serverPort = app.listen(PORT, () => {
        console.log(`🚀 Arduino SMS Server running on port ${PORT}`);
        console.log(`📡 API endpoints:`);
        console.log(`   GET  /api/health`);
        console.log(`   GET  /api/sms/status`);
        console.log(`   POST /api/sms/connect`);
        console.log(`   POST /api/sms/send`);
        console.log('');
        console.log('💡 Use the SMS testing interface at: src/html/sms-testing.html');
    });

    // Graceful shutdown
    process.on('SIGINT', () => {
        console.log('\n🛑 Shutting down server...');
        if (arduinoPort && arduinoPort.isOpen) {
            arduinoPort.close();
        }
        if (serverPort) {
            serverPort.close();
        }
        process.exit(0);
    });
}

// Parse command line arguments
const args = process.argv.slice(2);

if (args.includes('--server')) {
    console.log('🚀 Starting Arduino SMS Server...');
    startServer();
} else if (args.length >= 2) {
    let phoneNumber = args[0];
    let message = args.slice(1).join(' '); // Join remaining args as message

    // Basic validation
    if (!phoneNumber.startsWith('+')) {
        console.log('❌ Phone number should start with + (e.g., +1234567890)');
        process.exit(1);
    }

    if (message.length === 0) {
        console.log('❌ Message cannot be empty');
        process.exit(1);
    }

    console.log(`📱 SMS Mode: Sending to ${phoneNumber}`);
    console.log(`📱 Message: "${message}"\n`);

    // Run the test
    testArduinoCommunication(phoneNumber, message).then(() => {
        console.log('\n🏁 Test completed');
        process.exit(0);
    }).catch((error) => {
        console.log(`💥 Test failed: ${error.message}`);
        process.exit(1);
    });
} else if (args.length === 1) {
    console.log('❌ Both phone number and message are required for SMS sending');
    console.log('💡 Usage: node test_arduino_comm.js +1234567890 "Your message here"');
    console.log('💡 Server mode: node test_arduino_comm.js --server');
    process.exit(1);
} else {
    console.log('🔍 Communication Test Mode (no SMS will be sent)');
    console.log('💡 Server mode: node test_arduino_comm.js --server');
    console.log('');

    // Run the test
    testArduinoCommunication().then(() => {
        console.log('\n🏁 Test completed');
        process.exit(0);
    }).catch((error) => {
        console.log(`💥 Test failed: ${error.message}`);
        process.exit(1);
    });
}
