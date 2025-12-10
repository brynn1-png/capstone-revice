


class ArduinoTester {
    constructor() {
        this.serialPort = null;
        this.parser = null;
        this.isConnected = false;

        this.initializeElements();
        this.bindEvents();
        this.log('Arduino Testing Interface initialized');
    }

    initializeElements() {
        this.statusIndicator = document.getElementById('status-indicator');
        this.statusText = document.getElementById('status-text');
        this.checkPortBtn = document.getElementById('check-port-btn');
        this.connectBtn = document.getElementById('connect-btn');
        this.disconnectBtn = document.getElementById('disconnect-btn');
        this.pingBtn = document.getElementById('ping-btn');
        this.smsBtn = document.getElementById('sms-btn');
        this.clearLogBtn = document.getElementById('clear-log-btn');
        this.logArea = document.getElementById('log-area');
        this.phoneInput = document.getElementById('phone-input');
        this.messageInput = document.getElementById('message-input');
    }

    bindEvents() {
        this.checkPortBtn.addEventListener('click', () => this.checkPortAvailability());
        this.connectBtn.addEventListener('click', () => this.connect());
        this.disconnectBtn.addEventListener('click', () => this.disconnect());
        this.pingBtn.addEventListener('click', () => this.sendPing());
        this.smsBtn.addEventListener('click', () => this.sendTestSMS());
        this.clearLogBtn.addEventListener('click', () => this.clearLog());
    }

    log(message) {
        const timestamp = new Date().toLocaleTimeString();
        const logEntry = `[${timestamp}] ${message}\n`;
        this.logArea.textContent += logEntry;
        this.logArea.scrollTop = this.logArea.scrollHeight;
    }

    updateStatus(connected, text) {
        this.isConnected = connected;
        this.statusText.textContent = text;

        if (connected) {
            this.statusIndicator.className = 'status-indicator status-connected';
            this.connectBtn.disabled = true;
            this.disconnectBtn.disabled = false;
            this.pingBtn.disabled = false;
            this.smsBtn.disabled = false;
        } else {
            this.statusIndicator.className = 'status-indicator status-disconnected';
            this.connectBtn.disabled = false;
            this.disconnectBtn.disabled = true;
            this.pingBtn.disabled = true;
            this.smsBtn.disabled = true;
        }
    }

    async checkPortAvailability() {
        this.log('Checking port availability...');
        this.statusIndicator.className = 'status-indicator status-testing';
        this.statusText.textContent = 'Checking...';

        try {
            // This would require a backend API call since we can't access SerialPort directly from browser
            const response = await fetch('/api/arduino/check-port');
            const result = await response.json();

            if (result.available) {
                this.log(`Port ${result.port} is available: ${result.manufacturer}`);
                this.updateStatus(false, `Port available: ${result.port}`);
            } else {
                this.log('No Arduino port found');
                this.updateStatus(false, 'No Arduino port found');
            }
        } catch (error) {
            this.log(`Error checking port: ${error.message}`);
            this.updateStatus(false, 'Error checking port');
        }
    }

    async connect() {
        this.log('Connecting to Arduino...');
        this.statusIndicator.className = 'status-indicator status-testing';
        this.statusText.textContent = 'Connecting...';

        try {
            const response = await fetch('/api/arduino/connect', { method: 'POST' });
            const result = await response.json();

            if (result.success) {
                this.log('Successfully connected to Arduino');
                this.updateStatus(true, 'Connected');
            } else {
                this.log(`Failed to connect: ${result.error}`);
                this.updateStatus(false, 'Connection failed');
            }
        } catch (error) {
            this.log(`Error connecting: ${error.message}`);
            this.updateStatus(false, 'Connection error');
        }
    }

    async disconnect() {
        this.log('Disconnecting from Arduino...');

        try {
            const response = await fetch('/api/arduino/disconnect', { method: 'POST' });
            const result = await response.json();

            if (result.success) {
                this.log('Successfully disconnected');
                this.updateStatus(false, 'Disconnected');
            } else {
                this.log(`Error disconnecting: ${result.error}`);
            }
        } catch (error) {
            this.log(`Error disconnecting: ${error.message}`);
        }
    }

    async sendPing() {
        this.log('Sending ping command...');

        try {
            const response = await fetch('/api/arduino/ping', { method: 'POST' });
            const result = await response.json();

            if (result.success) {
                this.log('Ping successful');
            } else {
                this.log(`Ping failed: ${result.error}`);
            }
        } catch (error) {
            this.log(`Error sending ping: ${error.message}`);
        }
    }

    async sendTestSMS() {
        const phoneNumber = this.phoneInput.value.trim();
        const message = this.messageInput.value.trim();

        if (!phoneNumber) {
            this.log('Error: Please enter a phone number');
            return;
        }

        if (!message) {
            this.log('Error: Please enter a message');
            return;
        }

        this.log(`Sending SMS to ${phoneNumber}: "${message}"`);

        try {
            const response = await fetch('/api/arduino/send-sms', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    phoneNumber: phoneNumber,
                    message: message
                })
            });
            const result = await response.json();

            if (result.success) {
                this.log('SMS sent successfully');
                // Clear the inputs after successful send
                this.phoneInput.value = '';
                this.messageInput.value = '';
            } else {
                this.log(`SMS failed: ${result.error}`);
            }
        } catch (error) {
            this.log(`Error sending SMS: ${error.message}`);
        }
    }

    clearLog() {
        this.logArea.textContent = '';
        this.log('Log cleared');
    }
}

// Initialize the tester when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new ArduinoTester();
});
