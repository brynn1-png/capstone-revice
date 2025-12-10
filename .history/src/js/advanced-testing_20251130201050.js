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
