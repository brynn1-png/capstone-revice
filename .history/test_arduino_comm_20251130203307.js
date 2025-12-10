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

// Parse command line arguments
const args = process.argv.slice(2);
let phoneNumber = null;
let message = null;

if (args.length >= 2) {
    phoneNumber = args[0];
    message = args.slice(1).join(' '); // Join remaining args as message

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
} else if (args.length === 1) {
    console.log('❌ Both phone number and message are required for SMS sending');
    console.log('💡 Usage: node test_arduino_comm.js +1234567890 "Your message here"');
    process.exit(1);
} else {
    console.log('🔍 Communication Test Mode (no SMS will be sent)\n');
}

// Run the test
testArduinoCommunication(phoneNumber, message).then(() => {
    console.log('\n🏁 Test completed');
    process.exit(0);
}).catch((error) => {
    console.log(`💥 Test failed: ${error.message}`);
    process.exit(1);
});
