// SMS Testing Interface JavaScript
class SMSTestingInterface {
    constructor() {
        this.isConnected = false;
        this.smsHistory = [];
        this.stats = {
            total: 0,
            success: 0,
            failed: 0
        };

        this.init();
    }

    init() {
        this.setupEventListeners();
        this.updateStats();
        this.log('SMS Testing Interface initialized', 'info');
        this.log('Ready to test SMS functionality', 'info');
    }

    setupEventListeners() {
        // Connection buttons
        document.getElementById('check-connection-btn').addEventListener('click', () => this.checkConnection());
        document.getElementById('connect-btn').addEventListener('click', () => this.connect());
        document.getElementById('disconnect-btn').addEventListener('click', () => this.disconnect());

        // SMS buttons
        document.getElementById('send-sms-btn').addEventListener('click', () => this.sendSMS());
        document.getElementById('send-test-sequence-btn').addEventListener('click', () => this.sendTestSequence());
        document.getElementById('clear-form-btn').addEventListener('click', () => this.clearForm());

        // History and log buttons
        document.getElementById('clear-history-btn').addEventListener('click', () => this.clearHistory());
        document.getElementById('clear-log-btn').addEventListener('click', () => this.clearLog());
        document.getElementById('export-log-btn').addEventListener('click', () => this.exportLog());

        // Quick number buttons
        document.querySelectorAll('.quick-number-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.getElementById('phone-input').value = e.target.dataset.number;
            });
        });

        // Auto-update timestamp in message
        document.getElementById('message-input').addEventListener('focus', () => {
            const messageInput = document.getElementById('message-input');
            if (messageInput.value.includes('{{timestamp}}')) {
                const now = new Date();
                const timestamp = now.toLocaleString();
                messageInput.value = messageInput.value.replace('{{timestamp}}', timestamp);
            }
        });
    }

    async checkConnection() {
        this.log('🔍 Checking Arduino connection...', 'info');
        this.setStatus('testing', 'Checking connection...');

        try {
            const response = await fetch('http://localhost:3003/api/sms/status');
            const data = await response.json();

            if (data.success && data.connected) {
                this.isConnected = true;
                this.setStatus('connected', 'Connected to Arduino');
                this.enableSMSButtons(true);
                this.showResult('connection-results', 'success', 'Arduino is connected and ready');
                this.log('✅ Arduino connection verified', 'success');
            } else {
                this.isConnected = false;
                this.setStatus('disconnected', 'Not Connected');
                this.enableSMSButtons(false);
                this.showResult('connection-results', 'warning', 'Arduino is not connected. Please connect first.');
                this.log('❌ Arduino not connected', 'warning');
            }
        } catch (error) {
            this.isConnected = false;
            this.setStatus('disconnected', 'Connection Error');
            this.enableSMSButtons(false);
            this.showResult('connection-results', 'error', `Connection check failed: ${error.message}`);
            this.log(`❌ Connection check failed: ${error.message}`, 'error');
        }
    }

    async connect() {
        if (this.isConnected) {
            this.log('Already connected to Arduino', 'info');
            return;
        }

        this.log('🔌 Connecting to Arduino...', 'info');
        this.setStatus('testing', 'Connecting...');

        try {
            this.log('🔌 Connecting to Arduino...', 'info');
            this.setStatus('testing', 'Connecting...');

            const response = await fetch('http://localhost:3003/api/sms/connect', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({})
            });

            this.log(`📡 Response status: ${response.status}`, 'info');

            if (!response.ok) {
                const errorText = await response.text();
                this.log(`❌ HTTP Error: ${errorText}`, 'error');
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const responseText = await response.text();
            this.log(`📄 Response text: ${responseText}`, 'info');

            let data;
            try {
                data = JSON.parse(responseText);
            } catch (parseError) {
                this.log(`❌ JSON parse error: ${parseError.message}`, 'error');
                throw new Error(`Invalid JSON response: ${responseText}`);
            }

            if (data.success) {
                this.isConnected = true;
                this.setStatus('connected', 'Connected to Arduino');
                this.enableSMSButtons(true);
                this.showResult('connection-results', 'success', 'Successfully connected to Arduino');
                this.log('✅ Connected to Arduino successfully', 'success');
            } else {
                throw new Error(data.error || 'Connection failed');
            }
        } catch (error) {
            this.isConnected = false;
            this.setStatus('disconnected', 'Connection Failed');
            this.enableSMSButtons(false);
            this.showResult('connection-results', 'error', `Connection failed: ${error.message}`);
            this.log(`❌ Connection failed: ${error.message}`, 'error');
        }
    }

    disconnect() {
        this.isConnected = false;
        this.setStatus('disconnected', 'Disconnected');
        this.enableSMSButtons(false);
        this.showResult('connection-results', 'success', 'Disconnected from Arduino');
        this.log('🔌 Disconnected from Arduino', 'info');
    }

    async sendSMS(phoneNumber = null, message = null) {
        if (!this.isConnected) {
            this.showResult('sms-results', 'error', 'Not connected to Arduino. Please connect first.');
            this.log('❌ Cannot send SMS: Not connected to Arduino', 'error');
            return;
        }

        // Get values from form if not provided
        if (!phoneNumber) {
            phoneNumber = document.getElementById('phone-input').value.trim();
        }
        if (!message) {
            message = document.getElementById('message-input').value.trim();
        }

        // Validation
        if (!phoneNumber) {
            this.showResult('sms-results', 'error', 'Phone number is required');
            this.log('❌ Phone number is required', 'error');
            return;
        }

        if (!phoneNumber.startsWith('+')) {
            this.showResult('sms-results', 'error', 'Phone number must start with + (e.g., +639123456789)');
            this.log('❌ Phone number must start with +', 'error');
            return;
        }

        if (!message) {
            this.showResult('sms-results', 'error', 'Message cannot be empty');
            this.log('❌ Message cannot be empty', 'error');
            return;
        }

        if (message.length > 160) {
            this.showResult('sms-results', 'warning', `Message is ${message.length} characters. SMS may be split.`);
            this.log(`⚠️ Message length: ${message.length} characters`, 'warning');
        }

        this.log(`📤 Sending SMS to ${phoneNumber}...`, 'info');
        this.showProgress(true);
        this.setStatus('testing', 'Sending SMS...');

        const smsId = Date.now();
        const startTime = new Date();

        try {
            const response = await fetch('http://localhost:3003/api/sms/send', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    phoneNumber: phoneNumber,
                    message: message
                })
            });

            const data = await response.json();
            const endTime = new Date();
            const duration = endTime - startTime;

            this.stats.total++;

            if (data.success) {
                this.stats.success++;
                this.showResult('sms-results', 'success', `SMS sent successfully in ${duration}ms`);
                this.log(`✅ SMS sent successfully (${duration}ms)`, 'success');
                this.addToHistory(phoneNumber, message, 'success', duration);
            } else {
                this.stats.failed++;
                this.showResult('sms-results', 'error', `SMS failed: ${data.error || 'Unknown error'}`);
                this.log(`❌ SMS failed: ${data.error || 'Unknown error'}`, 'error');
                this.addToHistory(phoneNumber, message, 'error', duration, data.error);
            }

        } catch (error) {
            this.stats.failed++;
            const endTime = new Date();
            const duration = endTime - startTime;
            this.showResult('sms-results', 'error', `SMS error: ${error.message}`);
            this.log(`❌ SMS error: ${error.message}`, 'error');
            this.addToHistory(phoneNumber, message, 'error', duration, error.message);
        }

        this.showProgress(false);
        this.setStatus('connected', 'Connected to Arduino');
        this.updateStats();
    }

    async sendTestSequence() {
        if (!this.isConnected) {
            this.showResult('sms-results', 'error', 'Not connected to Arduino. Please connect first.');
            return;
        }

        const basePhoneNumber = document.getElementById('phone-input').value.trim();
        if (!basePhoneNumber || !basePhoneNumber.startsWith('+')) {
            this.showResult('sms-results', 'error', 'Valid phone number required for test sequence');
            return;
        }

        this.log('🔄 Starting SMS test sequence (5 SMS)...', 'info');
        this.showResult('sms-results', 'success', 'Starting test sequence...');

        const messages = [
            'Test SMS 1/5 - Connection Test',
            'Test SMS 2/5 - Message Delivery',
            'Test SMS 3/5 - Network Stability',
            'Test SMS 4/5 - SIM800L Functionality',
            'Test SMS 5/5 - Test Sequence Complete'
        ];

        for (let i = 0; i < messages.length; i++) {
            this.log(`Sending test SMS ${i + 1}/5...`, 'info');
            await this.sendSMS(basePhoneNumber, messages[i]);

            // Wait 2 seconds between SMS (to avoid overwhelming the module)
            if (i < messages.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
        }

        this.log('✅ Test sequence completed', 'success');
        this.showResult('sms-results', 'success', 'Test sequence completed! Check your phone for 5 test messages.');
    }

    addToHistory(phoneNumber, message, status, duration, error = null) {
        const historyItem = {
            id: Date.now(),
            timestamp: new Date().toLocaleString(),
            phoneNumber: phoneNumber,
            message: message.substring(0, 50) + (message.length > 50 ? '...' : ''),
            status: status,
            duration: duration,
            error: error
        };

        this.smsHistory.unshift(historyItem);

        // Keep only last 50 items
        if (this.smsHistory.length > 50) {
            this.smsHistory = this.smsHistory.slice(0, 50);
        }

        this.updateHistoryDisplay();
    }

    updateHistoryDisplay() {
        const historyDiv = document.getElementById('sms-history');

        if (this.smsHistory.length === 0) {
            historyDiv.innerHTML = '<p style="text-align: center; color: #666; margin: 20px 0;">No SMS sent yet</p>';
            return;
        }

        historyDiv.innerHTML = this.smsHistory.map(item => `
            <div class="sms-item ${item.status}">
                <div class="sms-timestamp">${item.timestamp}</div>
                <strong>${item.phoneNumber}</strong> - ${item.message}
                <br><small>${item.status === 'success' ? '✅' : '❌'} ${item.duration}ms ${item.error ? '- ' + item.error : ''}</small>
            </div>
        `).join('');
    }

    clearHistory() {
        this.smsHistory = [];
        this.updateHistoryDisplay();
        this.log('🗑️ SMS history cleared', 'info');
    }

    clearForm() {
        document.getElementById('phone-input').value = '+639123456789';
        document.getElementById('message-input').value = 'Test SMS from SMS Testing Interface - {{timestamp}}';
        this.showResult('sms-results', '', '');
        this.log('🧹 Form cleared', 'info');
    }

    clearLog() {
        document.getElementById('log-area').innerHTML = '';
        this.log('🧹 Log cleared', 'info');
    }

    exportLog() {
        const logContent = document.getElementById('log-area').innerText;
        const blob = new Blob([logContent], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sms-test-log-${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.log('📄 Log exported', 'info');
    }

    updateStats() {
        document.getElementById('total-sms').textContent = this.stats.total;
        document.getElementById('success-sms').textContent = this.stats.success;
        document.getElementById('failed-sms').textContent = this.stats.failed;

        const successRate = this.stats.total > 0 ? Math.round((this.stats.success / this.stats.total) * 100) : 0;
        document.getElementById('success-rate').textContent = `${successRate}%`;
    }

    setStatus(status, text) {
        const indicator = document.getElementById('status-indicator');
        const statusText = document.getElementById('status-text');

        indicator.className = 'status-indicator';
        switch (status) {
            case 'connected':
                indicator.classList.add('status-connected');
                statusText.textContent = text;
                break;
            case 'disconnected':
                indicator.classList.add('status-disconnected');
                statusText.textContent = text;
                break;
            case 'testing':
                indicator.classList.add('status-testing');
                statusText.textContent = text;
                break;
        }
    }

    enableSMSButtons(enabled) {
        const buttons = ['send-sms-btn', 'send-test-sequence-btn'];
        buttons.forEach(id => {
            document.getElementById(id).disabled = !enabled;
        });
        document.getElementById('disconnect-btn').disabled = !enabled;
    }

    showProgress(show) {
        const progressBar = document.getElementById('sms-progress');
        if (show) {
            progressBar.style.display = 'block';
            const fill = progressBar.querySelector('.progress-fill');
            fill.style.width = '0%';
            setTimeout(() => fill.style.width = '100%', 100);
        } else {
            progressBar.style.display = 'none';
        }
    }

    showResult(elementId, type, message) {
        const element = document.getElementById(elementId);
        element.className = `test-results ${type}`;
        element.textContent = message;
        element.style.display = type ? 'block' : 'none';

        // Auto-hide success messages after 5 seconds
        if (type === 'success') {
            setTimeout(() => {
                element.style.display = 'none';
            }, 5000);
        }
    }

    log(message, type = 'info') {
        const logArea = document.getElementById('log-area');
        const timestamp = new Date().toLocaleTimeString();
        const emoji = {
            'info': '📝',
            'success': '✅',
            'warning': '⚠️',
            'error': '❌'
        };

        logArea.innerHTML += `[${timestamp}] ${emoji[type] || '📝'} ${message}\n`;
        logArea.scrollTop = logArea.scrollHeight;

        // Also log to console for debugging
        console.log(`[${type.toUpperCase()}] ${message}`);
    }
}

// Initialize the SMS testing interface when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new SMSTestingInterface();
});
