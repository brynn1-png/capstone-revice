// Advanced Testing Interface JavaScript
class AdvancedTestingInterface {
    constructor() {
        this.arduinoPort = null;
        this.arduinoConnected = false;
        this.rfidConnected = false;
        this.testResults = {
            arduino: [],
            rfid: [],
            system: []
        };

        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setupTabs();
        this.log('Advanced Testing Interface initialized', 'system');
    }

    setupTabs() {
        const tabButtons = document.querySelectorAll('.tab-button');
        const tabContents = document.querySelectorAll('.tab-content');

        tabButtons.forEach(button => {
            button.addEventListener('click', () => {
                // Remove active class from all tabs
                tabButtons.forEach(btn => btn.classList.remove('active'));
                tabContents.forEach(content => content.classList.remove('active'));

                // Add active class to clicked tab
                button.classList.add('active');
                const tabId = button.getAttribute('data-tab') + '-tab';
                document.getElementById(tabId).classList.add('active');
            });
        });
    }

    setupEventListeners() {
        // Arduino tab events
        document.getElementById('check-arduino-port-btn').addEventListener('click', () => this.checkArduinoPorts());
        document.getElementById('connect-arduino-btn').addEventListener('click', () => this.connectToArduino());
        document.getElementById('disconnect-arduino-btn').addEventListener('click', () => this.disconnectArduino());
        document.getElementById('ping-arduino-btn').addEventListener('click', () => this.pingArduino());
        document.getElementById('check-network-btn').addEventListener('click', () => this.checkNetwork());
        document.getElementById('check-signal-btn').addEventListener('click', () => this.checkSignal());
        document.getElementById('send-sms-btn').addEventListener('click', () => this.sendSMS());
        document.getElementById('test-sms-sequence-btn').addEventListener('click', () => this.testSMSSequence());
        document.getElementById('clear-arduino-log-btn').addEventListener('click', () => this.clearArduinoLog());

        // RFID tab events
        document.getElementById('check-rfid-status-btn').addEventListener('click', () => this.checkRFIDStatus());
        document.getElementById('start-rfid-scan-btn').addEventListener('click', () => this.startRFIDScan());
        document.getElementById('stop-rfid-scan-btn').addEventListener('click', () => this.stopRFIDScan());
        document.getElementById('test-rfid-connection-btn').addEventListener('click', () => this.testRFIDConnection());
        document.getElementById('test-rfid-read-btn').addEventListener('click', () => this.testRFIDRead());
        document.getElementById('clear-rfid-log-btn').addEventListener('click', () => this.clearRFIDLog());

        // System tab events
        document.getElementById('test-database-btn').addEventListener('click', () => this.testDatabase());
        document.getElementById('test-api-endpoints-btn').addEventListener('click', () => this.testAPIEndpoints());
        document.getElementById('test-file-system-btn').addEventListener('click', () => this.testFileSystem());
        document.getElementById('run-full-system-test-btn').addEventListener('click', () => this.runFullSystemTest());
    }

    // Arduino Testing Methods
    async checkArduinoPorts() {
        this.log('Checking available serial ports...', 'arduino');
        this.setArduinoStatus('testing');

        try {
            const response = await fetch('/api/ports');
            const data = await response.json();

            if (data.success) {
                this.log(`Found ${data.ports.length} serial ports:`, 'arduino');
                data.ports.forEach(port => {
                    this.log(`  - ${port.path}: ${port.manufacturer || 'Unknown'}`, 'arduino');
                });

                const arduinoPort = data.ports.find(port =>
                    port.manufacturer && port.manufacturer.toLowerCase().includes('arduino') ||
                    port.path.includes('COM') ||
                    port.path.includes('ttyACM') ||
                    port.path.includes('ttyUSB')
                );

                if (arduinoPort) {
                    this.log(`✅ Arduino detected on port: ${arduinoPort.path}`, 'arduino');
                    this.arduinoPort = arduinoPort.path;
                    this.showTestResults('arduino', 'success', 'Arduino port detected successfully');
                } else {
                    this.log('❌ No Arduino device found', 'arduino');
                    this.showTestResults('arduino', 'error', 'No Arduino device detected');
                }
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            this.log(`❌ Error checking ports: ${error.message}`, 'arduino');
            this.showTestResults('arduino', 'error', `Port check failed: ${error.message}`);
        }

        this.setArduinoStatus('disconnected');
    }

    async connectToArduino() {
        if (!this.arduinoPort) {
            this.log('❌ No Arduino port selected. Please check ports first.', 'arduino');
            return;
        }

        this.log('🔌 Connecting to Arduino...', 'arduino');
        this.setArduinoStatus('testing');

        try {
            const response = await fetch('/api/arduino/connect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ port: this.arduinoPort })
            });

            const data = await response.json();

            if (data.success) {
                this.arduinoConnected = true;
                this.setArduinoStatus('connected');
                this.enableArduinoButtons(true);
                this.log('✅ Connected to Arduino successfully', 'arduino');
                this.showTestResults('arduino', 'success', 'Arduino connection established');
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            this.log(`❌ Connection failed: ${error.message}`, 'arduino');
            this.setArduinoStatus('disconnected');
            this.showTestResults('arduino', 'error', `Connection failed: ${error.message}`);
        }
    }

    disconnectArduino() {
        this.arduinoConnected = false;
        this.setArduinoStatus('disconnected');
        this.enableArduinoButtons(false);
        this.log('🔌 Disconnected from Arduino', 'arduino');
    }

    async pingArduino() {
        if (!this.arduinoConnected) return;

        this.log('📡 Sending AT ping to Arduino...', 'arduino');
        this.showProgress('arduino', true);

        try {
            const response = await fetch('/api/arduino/command', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: 'AT' })
            });

            const data = await response.json();

            if (data.success) {
                this.log('✅ Arduino responded to AT command', 'arduino');
                this.showTestResults('arduino', 'success', 'AT ping successful');
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            this.log(`❌ AT ping failed: ${error.message}`, 'arduino');
            this.showTestResults('arduino', 'error', `AT ping failed: ${error.message}`);
        }

        this.showProgress('arduino', false);
    }

    async checkNetwork() {
        if (!this.arduinoConnected) return;

        this.log('📶 Checking network registration...', 'arduino');
        this.showProgress('arduino', true);

        try {
            const response = await fetch('/api/arduino/command', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: 'AT+CREG?' })
            });

            const data = await response.json();

            if (data.success) {
                this.log('✅ Network check completed', 'arduino');
                this.showTestResults('arduino', 'success', 'Network registration check completed');
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            this.log(`❌ Network check failed: ${error.message}`, 'arduino');
            this.showTestResults('arduino', 'error', `Network check failed: ${error.message}`);
        }

        this.showProgress('arduino', false);
    }

    async checkSignal() {
        if (!this.arduinoConnected) return;

        this.log('📊 Checking signal quality...', 'arduino');
        this.showProgress('arduino', true);

        try {
            const response = await fetch('/api/arduino/command', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: 'AT+CSQ' })
            });

            const data = await response.json();

            if (data.success) {
                this.log('✅ Signal quality check completed', 'arduino');
                this.showTestResults('arduino', 'success', 'Signal quality check completed');
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            this.log(`❌ Signal check failed: ${error.message}`, 'arduino');
            this.showTestResults('arduino', 'error', `Signal check failed: ${error.message}`);
        }

        this.showProgress('arduino', false);
    }

    async sendSMS() {
        if (!this.arduinoConnected) return;

        const phoneNumber = document.getElementById('sms-phone-input').value.trim();
        const message = document.getElementById('sms-message-input').value.trim();

        if (!phoneNumber || !message) {
            this.log('❌ Phone number and message are required', 'arduino');
            this.showTestResults('arduino', 'error', 'Phone number and message are required');
            return;
        }

        if (!phoneNumber.startsWith('+')) {
            this.log('❌ Phone number must start with +', 'arduino');
            this.showTestResults('arduino', 'error', 'Phone number must start with +');
            return;
        }

        this.log(`📱 Sending SMS to ${phoneNumber}...`, 'arduino');
        this.showProgress('sms', true);

        try {
            const response = await fetch('/api/sms/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phoneNumber, message })
            });

            const data = await response.json();

            if (data.success) {
                this.log('✅ SMS sent successfully', 'arduino');
                this.showTestResults('arduino', 'success', 'SMS sent successfully');
            } else {
                throw new Error(data.error);
            }
        } catch (error) {
            this.log(`❌ SMS send failed: ${error.message}`, 'arduino');
            this.showTestResults('arduino', 'error', `SMS send failed: ${error.message}`);
        }

        this.showProgress('sms', false);
    }

    async testSMSSequence() {
        if (!this.arduinoConnected) return;

        this.log('🔄 Starting SMS test sequence...', 'arduino');
        this.showProgress('sms', true);

        const tests = [
            { name: 'AT Ping', command: 'AT' },
            { name: 'Network Check', command: 'AT+CREG?' },
            { name: 'Signal Check', command: 'AT+CSQ' },
            { name: 'SMS Text Mode', command: 'AT+CMGF=1' }
        ];

        let passed = 0;
        let failed = 0;

        for (const test of tests) {
            try {
                this.log(`Testing: ${test.name}`, 'arduino');
                const response = await fetch('/api/arduino/command', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ command: test.command })
                });

                const data = await response.json();

                if (data.success) {
                    this.log(`✅ ${test.name} passed`, 'arduino');
                    passed++;
                } else {
                    this.log(`❌ ${test.name} failed: ${data.error}`, 'arduino');
                    failed++;
                }

                // Wait a bit between tests
                await new Promise(resolve => setTimeout(resolve, 1000));
            } catch (error) {
                this.log(`❌ ${test.name} error: ${error.message}`, 'arduino');
                failed++;
            }
        }

        // Send test SMS
        const phoneNumber = document.getElementById('sms-phone-input').value.trim();
        const message = 'Test SMS from Advanced Testing Interface';

        if (phoneNumber) {
            try {
                this.log('Sending test SMS...', 'arduino');
                const response = await fetch('/api/sms/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phoneNumber, message })
                });

                const data = await response.json();

                if (data.success) {
                    this.log('✅ Test SMS sent successfully', 'arduino');
                    passed++;
                } else {
                    this.log(`❌ Test SMS failed: ${data.error}`, 'arduino');
                    failed++;
                }
            } catch (error) {
                this.log(`❌ Test SMS error: ${error.message}`, 'arduino');
                failed++;
            }
        }

        this.showProgress('sms', false);

        const result = `SMS sequence completed: ${passed} passed, ${failed} failed`;
        if (failed === 0) {
            this.showTestResults('arduino', 'success', result);
        } else {
            this.showTestResults('arduino', 'warning', result);
        }
    }

    // RFID Testing Methods
    async checkRFIDStatus() {
        this.log('🔍 Checking RFID system status...', 'rfid');
        this.setRFIDStatus('testing');

        try {
            const response = await fetch('/api/rfid/status');
            const data = await response.json();

            if (data.connected) {
                this.rfidConnected = true;
                this.setRFIDStatus('connected');
                this.log('✅ RFID system is connected', 'rfid');
                this.showTestResults('rfid', 'success', 'RFID system is operational');
            } else {
                this.rfidConnected = false;
                this.setRFIDStatus('disconnected');
                this.log('❌ RFID system is not connected', 'rfid');
                this.showTestResults('rfid', 'warning', 'RFID system is not connected');
            }
        } catch (error) {
            this.log(`❌ RFID status check failed: ${error.message}`, 'rfid');
            this.setRFIDStatus('disconnected');
            this.showTestResults('rfid', 'error', `RFID status check failed: ${error.message}`);
        }
    }

    async testRFIDConnection() {
        this.log('🔗 Testing RFID connection...', 'rfid');
        this.showProgress('rfid', true);

        try {
            const response = await fetch('/api/rfid/test-connection');
            const data = await response.json();

            if (data.success) {
                this.log('✅ RFID connection test passed', 'rfid');
                this.showTestResults('rfid', 'success', 'RFID connection test successful');
            } else {
                throw new Error(data.error || 'Connection test failed');
            }
        } catch (error) {
            this.log(`❌ RFID connection test failed: ${error.message}`, 'rfid');
            this.showTestResults('rfid', 'error', `RFID connection test failed: ${error.message}`);
        }

        this.showProgress('rfid', false);
    }

    async testRFIDRead() {
        this.log('📖 Testing RFID read functionality...', 'rfid');
        this.showProgress('rfid', true);

        try {
            const response = await fetch('/api/rfid/test-read', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ timeout: 10000 })
            });

            const data = await response.json();

            if (data.success) {
                this.log(`✅ RFID read test successful: ${data.tagId || 'No tag detected'}`, 'rfid');
                this.showTestResults('rfid', 'success', 'RFID read test completed');
            } else {
                throw new Error(data.error || 'Read test failed');
            }
        } catch (error) {
            this.log(`❌ RFID read test failed: ${error.message}`, 'rfid');
            this.showTestResults('rfid', 'error', `RFID read test failed: ${error.message}`);
        }

        this.showProgress('rfid', false);
    }

    // System Testing Methods
    async testDatabase() {
        this.log('🗄️ Testing database connection...', 'system');
        this.showProgress('system', true);

        try {
            const response = await fetch('/api/health');
            const data = await response.json();

            if (data.success) {
                this.log('✅ Database connection test passed', 'system');
                this.showTestResults('system', 'success', 'Database connection is healthy');
            } else {
                throw new Error('Database health check failed');
            }
        } catch (error) {
            this.log(`❌ Database test failed: ${error.message}`, 'system');
            this.showTestResults('system', 'error', `Database test failed: ${error.message}`);
        }

        this.showProgress('system', false);
    }

    async testAPIEndpoints() {
        this.log('🔗 Testing API endpoints...', 'system');
        this.showProgress('system', true);

        const endpoints = [
            '/api/health',
            '/api/sms/status',
            '/api/rfid/status'
        ];

        let passed = 0;
        let failed = 0;

        for (const endpoint of endpoints) {
            try {
                const response = await fetch(endpoint);
                if (response.ok) {
                    this.log(`✅ ${endpoint} - OK`, 'system');
                    passed++;
                } else {
                    this.log(`❌ ${endpoint} - Failed (${response.status})`, 'system');
                    failed++;
                }
            } catch (error) {
                this.log(`❌ ${endpoint} - Error: ${error.message}`, 'system');
                failed++;
            }
        }

        this.showProgress('system', false);

        const result = `API endpoints test: ${passed} passed, ${failed} failed`;
        if (failed === 0) {
            this.showTestResults('system', 'success', result);
        } else {
            this.showTestResults('system', 'error', result);
        }
    }

    async testFileSystem() {
        this.log('📁 Testing file system access...', 'system');
        this.showProgress('system', true);

        try {
            // Test if we can access the src directory
            const response = await fetch('/src/package.json');
            if (response.ok) {
                this.log('✅ File system access test passed', 'system');
                this.showTestResults('system', 'success', 'File system access is working');
            } else {
                throw new Error('Cannot access file system');
            }
        } catch (error) {
            this.log(`❌ File system test failed: ${error.message}`, 'system');
            this.showTestResults('system', 'error', `File system test failed: ${error.message}`);
        }

        this.showProgress('system', false);
    }

    async runFullSystemTest() {
        this.log('🚀 Starting full system test...', 'system');

        // Run all tests in sequence
        await this.testDatabase();
        await this.testAPIEndpoints();
        await this.testFileSystem();

        if (this.arduinoConnected) {
            await this.pingArduino();
            await this.checkNetwork();
            await this.checkSignal();
        }

        if (this.rfidConnected) {
            await this.testRFIDConnection();
        }

        this.log('✅ Full system test completed', 'system');
        this.showTestResults('system', 'success', 'Full system test completed');
    }

    // Utility Methods
    setArduinoStatus(status) {
        const indicator = document.getElementById('arduino-status-indicator');
        const text = document.getElementById('arduino-status-text');

        indicator.className = 'status-indicator';
        switch (status) {
            case 'connected':
                indicator.classList.add('status-connected');
                text.textContent = 'Connected';
                break;
            case 'disconnected':
                indicator.classList.add('status-disconnected');
                text.textContent = 'Disconnected';
                break;
            case 'testing':
                indicator.classList.add('status-testing');
                text.textContent = 'Testing...';
                break;
        }
    }

    setRFIDStatus(status) {
        const indicator = document.getElementById('rfid-status-indicator');
        const text = document.getElementById('rfid-status-text');

        indicator.className = 'status-indicator';
        switch (status) {
            case 'connected':
                indicator.classList.add('status-connected');
                text.textContent = 'Connected';
                break;
            case 'disconnected':
                indicator.classList.add('status-disconnected');
                text.textContent = 'Not Connected';
                break;
            case 'testing':
                indicator.classList.add('status-testing');
                text.textContent = 'Testing...';
                break;
        }
    }

    enableArduinoButtons(enabled) {
        const buttons = ['ping-arduino-btn', 'check-network-btn', 'check-signal-btn', 'send-sms-btn', 'test-sms-sequence-btn'];
        buttons.forEach(id => {
            document.getElementById(id).disabled = !enabled;
        });
        document.getElementById('disconnect-arduino-btn').disabled = !enabled;
    }

    showProgress(type, show) {
        const progressBar = document.getElementById(`${type}-progress`);
        if (show) {
            progressBar.style.display = 'block';
            const fill = progressBar.querySelector('.progress-fill');
            fill.style.width = '0%';
            setTimeout(() => fill.style.width = '100%', 100);
        } else {
            progressBar.style.display = 'none';
        }
    }

    showTestResults(type, status, message) {
        const resultsDiv = document.getElementById(`${type}-test-results`);
        resultsDiv.className = `test-results ${status}`;
        resultsDiv.textContent = message;
        resultsDiv.style.display = 'block';

        // Auto-hide after 5 seconds
        setTimeout(() => {
            resultsDiv.style.display = 'none';
        }, 5000);
    }

    log(message, type = 'system') {
        const logArea = document.getElementById(`${type}-log-area`);
        if (logArea) {
            const timestamp = new Date().toLocaleTimeString();
            logArea.innerHTML += `[${timestamp}] ${message}\n`;
            logArea.scrollTop = logArea.scrollHeight;
        }

        // Also log to console for debugging
        console.log(`[${type.toUpperCase()}] ${message}`);
    }

    clearArduinoLog() {
        document.getElementById('arduino-log-area').innerHTML = '';
    }

    clearRFIDLog() {
        document.getElementById('rfid-log-area').innerHTML = '';
    }

    // RFID methods (placeholders for now)
    startRFIDScan() {
        this.log('🔄 Starting RFID scan...', 'rfid');
        // Implementation would depend on RFID server API
    }

    stopRFIDScan() {
        this.log('⏹️ Stopping RFID scan...', 'rfid');
        // Implementation would depend on RFID server API
    }
}

// Initialize the testing interface when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new AdvancedTestingInterface();
});
