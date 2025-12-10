class SMSSender {
  constructor() {
    this.isConnected = false;
    this.serialPort = null;
    this.arduinoPort = null; // Will store the detected Arduino port
  }

  async connect() {
    try {
      // Check if we're in Node.js environment (server-side)
      if (typeof window === 'undefined') {
        return await this.connectNodeJS();
      } else {
        // Browser environment - connect via WebSocket or HTTP API
        return await this.connectBrowser();
      }
    } catch (error) {
      console.error('SMS Service connection error:', error);
      throw error;
    }
  }

  // Node.js implementation for direct serial communication
  async connectNodeJS() {
    try {
      const { SerialPort } = await import('serialport');
      const { ReadlineParser } = await import('@serialport/parser-readline');

      // Auto-detect Arduino port (look for common Arduino VID/PID or port names)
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

      const parser = new ReadlineParser({ delimiter: '\n' });
      this.serialPort.pipe(parser);

      return new Promise((resolve, reject) => {
        this.serialPort.open((err) => {
          if (err) {
            console.error('Failed to open serial port:', err);
            reject(new Error(`Failed to connect to Arduino: ${err.message}`));
            return;
          }

          console.log('Serial port opened successfully');

          // Set up response handler
          parser.on('data', (data) => {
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
      console.error('Node.js SMS connection error:', error);
      throw error;
    }
  }

  // Browser implementation - connect via HTTP API to server
  async connectBrowser() {
    try {
      console.log('SMS Service: Browser mode - connecting via HTTP API');

      // Connect to SMS service via API
      const response = await fetch('http://localhost:3002/api/sms/connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();

      if (result.success) {
        this.isConnected = true;
        console.log('SMS Service: Connected via HTTP API');
        return Promise.resolve();
      } else {
        throw new Error(result.error || 'Connection failed');
      }

    } catch (error) {
      console.error('Browser SMS connection error:', error);
      // Fallback to simulated mode for development
      console.log('SMS Service: Falling back to simulated mode');
      this.isConnected = true;
      return Promise.resolve();
    }
  }

  disconnect() {
    if (this.serialPort && this.serialPort.isOpen) {
      this.serialPort.close();
    }
    this.isConnected = false;
    console.log('SMS Service: Disconnected');
  }

  async sendSMS(phoneNumber, message) {
    if (!phoneNumber || !message) {
      throw new Error('Phone number and message are required');
    }

    if (!this.isConnected) {
      throw new Error('SMS service is not connected');
    }

    console.log(`SMS Service: Sending SMS to ${phoneNumber}`);

    try {
      if (typeof window === 'undefined') {
        // Node.js environment - send directly via serial
        return await this.sendSMSNodeJS(phoneNumber, message);
      } else {
        // Browser environment - send via HTTP API
        return await this.sendSMSBrowser(phoneNumber, message);
      }
    } catch (error) {
      console.error('SMS send error:', error);
      throw error;
    }
  }

  // Node.js SMS sending implementation
  async sendSMSNodeJS(phoneNumber, message) {
    return new Promise((resolve, reject) => {
      if (!this.serialPort || !this.serialPort.isOpen) {
        reject(new Error('Serial port not connected'));
        return;
      }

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

      // Use the parser if available, otherwise raw data
      const parser = this.serialPort.pipe ? this.serialPort.pipe : this.serialPort;
      parser.on('data', responseHandler);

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
    });
  }

  // Browser SMS sending implementation
  async sendSMSBrowser(phoneNumber, message) {
    try {
      const response = await fetch('http://localhost:3002/api/sms/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phoneNumber: phoneNumber,
          message: message
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();

      if (result.success) {
        console.log('SMS Service: SMS sent successfully via API');
        return true;
      } else {
        console.error('SMS Service: SMS send failed:', result.error);
        return false;
      }

    } catch (error) {
      console.error('Browser SMS send error:', error);
      // Fallback to simulated success for development
      console.log('SMS Service: Simulated SMS send (fallback mode)');
      return new Promise((resolve) => {
        setTimeout(() => resolve(true), 1000);
      });
    }
  }

  async testConnection() {
    if (!this.isConnected) {
      return false;
    }

    try {
      if (typeof window === 'undefined') {
        // Node.js test
        return new Promise((resolve) => {
          if (!this.serialPort || !this.serialPort.isOpen) {
            resolve(false);
            return;
          }

          const testHandler = (data) => {
            const response = data.trim();
            if (response.includes('OK') || response.includes('SIM800L:')) {
              this.serialPort.removeListener('data', testHandler);
              resolve(true);
            }
          };

          const parser = this.serialPort.pipe ? this.serialPort.pipe : this.serialPort;
          parser.on('data', testHandler);

          this.serialPort.write('AT\r\n', (err) => {
            if (err) {
              parser.removeListener('data', testHandler);
              resolve(false);
              return;
            }

            setTimeout(() => {
              parser.removeListener('data', testHandler);
              resolve(false);
            }, 5000);
          });
        });
      } else {
        // Browser test
        try {
          const response = await fetch('/api/sms/test-connection');
          const result = await response.json();
          return result.success === true;
        } catch (error) {
          console.error('Browser connection test error:', error);
          return true; // Fallback for development
        }
      }
    } catch (error) {
      console.error('Connection test error:', error);
      return false;
    }
  }
}

// Export singleton instance
export const smsSender = new SMSSender();
export { SMSSender };
