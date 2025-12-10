/**
 * Yanzeo SR3308 UHF RFID Reader - USB HID Direct Integration
 * 
 * This module reads RFID tags directly from the Yanzeo SR3308 reader via USB HID
 * without using keyboard emulation. This provides:
 * - Direct hardware communication
 * - Better reliability and faster response times
 * - Ability to control reader settings programmatically
 * - No interference with system keyboard input
 * 
 * Installation: npm install node-hid
 * 
 * Configuration in Reader Demo Software:
 * - Output Mode: USB_HID (not Virtual Keyboard)
 * - Work Mode: Read Tag Mode (Active)
 * - Data Output Format: Choose your preferred format
 */

const HID = require('node-hid');
const EventEmitter = require('events');

class YanzeoSR3308Reader extends EventEmitter {
    constructor(options = {}) {
        super();

        // Yanzeo SR3308 USB identifiers
        // These are standard for the SR3308 model
        this.VENDOR_ID = 0x07B8;    // Yanzeo vendor ID (may vary by region/version)
        this.PRODUCT_ID = 0x0B15;   // SR3308 product ID (common variant)

        // Allow override for different hardware versions
        if (options.vendorId) this.VENDOR_ID = options.vendorId;
        if (options.productId) this.PRODUCT_ID = options.productId;

        this.device = null;
        this.isConnected = false;
        this.readTimeout = options.readTimeout || 100; // ms between read attempts
        this.readInterval = null;
        this.buffer = Buffer.alloc(0);
        
        // Parser configuration
        this.parseMode = options.parseMode || 'auto'; // 'auto', 'epc', 'hex', 'decimal'
        this.tagLength = options.tagLength || 12; // Expected tag length (can vary)
        this.enableLogging = options.enableLogging !== false;
    }

    /**
     * Connect to the Yanzeo reader
     */
    connect() {
        try {
            // List all HID devices
            const devices = HID.devices();
            
            if (this.enableLogging) {
                console.log('[Yanzeo] Scanning for connected RFID readers...');
                console.log(`[Yanzeo] Looking for: Vendor ID 0x${this.VENDOR_ID.toString(16).toUpperCase()}, Product ID 0x${this.PRODUCT_ID.toString(16).toUpperCase()}`);
            }

            // Find Yanzeo device
            let yanzeoDevice = devices.find(d => 
                d.vendorId === this.VENDOR_ID && 
                d.productId === this.PRODUCT_ID
            );

            // If not found with standard IDs, try to find ANY device that might be the reader
            if (!yanzeoDevice) {
                console.warn('[Yanzeo] Device not found with standard IDs. Available USB devices:');
                devices.forEach(d => {
                    console.log(`  - ${d.manufacturer} ${d.product} (VID: 0x${(d.vendorId || 0).toString(16).toUpperCase()}, PID: 0x${(d.productId || 0).toString(16).toUpperCase()})`);
                });
                throw new Error('Yanzeo SR3308 reader not found. Please check connection and USB IDs.');
            }

            // Open connection to device
            this.device = new HID.HID(yanzeoDevice.path);
            this.isConnected = true;

            if (this.enableLogging) {
                console.log('[Yanzeo] ✓ Connected to reader');
                console.log(`[Yanzeo] Device: ${yanzeoDevice.manufacturer} ${yanzeoDevice.product}`);
                console.log(`[Yanzeo] Path: ${yanzeoDevice.path}`);
            }

            // Start reading
            this._startReading();

            // Handle device disconnection
            this.device.on('error', (error) => {
                console.error('[Yanzeo] Device error:', error);
                this.emit('error', error);
                this._cleanup();
            });

            return true;
        } catch (error) {
            console.error('[Yanzeo] Connection failed:', error.message);
            this.isConnected = false;
            this.emit('error', error);
            return false;
        }
    }

    /**
     * Start reading from device
     */
    _startReading() {
        if (this.readInterval) clearInterval(this.readInterval);

        this.readInterval = setInterval(() => {
            if (!this.device || !this.isConnected) return;

            try {
                // Read data from device (non-blocking)
                const data = this.device.readSync();
                
                if (data && data.length > 0) {
                    this._processData(Buffer.from(data));
                }
            } catch (error) {
                console.error('[Yanzeo] Read error:', error.message);
            }
        }, this.readTimeout);
    }

    /**
     * Process incoming HID data
     */
    _processData(data) {
        // Append to buffer
        this.buffer = Buffer.concat([this.buffer, data]);

        // Look for valid RFID tag patterns in buffer
        let processedData = false;

        while (this.buffer.length > 0) {
            // Try different parsing modes
            const tag = this._parseTag();
            
            if (tag) {
                if (this.enableLogging) {
                    console.log(`[Yanzeo] Tag scanned: ${tag}`);
                }
                this.emit('scan', tag);
                processedData = true;
            } else {
                break; // Not enough data for complete tag yet
            }
        }

        // Prevent buffer from growing indefinitely
        if (this.buffer.length > 1000) {
            this.buffer = this.buffer.slice(-500);
        }
    }

    /**
     * Parse RFID tag from buffer based on configured format
     * Returns the tag if found, null otherwise
     */
    _parseTag() {
        // Try to identify tag patterns
        
        // Method 1: Look for ASCII hex digits (most common format from Yanzeo)
        // Tags are typically transmitted as ASCII hex strings
        const asciiMatch = this._findAsciiHexTag();
        if (asciiMatch) {
            return asciiMatch;
        }

        // Method 2: Look for raw binary patterns
        const binaryMatch = this._findBinaryTag();
        if (binaryMatch) {
            return binaryMatch;
        }

        // Method 3: Extract data between delimiters (0x0D = CR, 0x0A = LF)
        const delimiterMatch = this._findDelimitedTag();
        if (delimiterMatch) {
            return delimiterMatch;
        }

        return null;
    }

    /**
     * Find ASCII hex encoded tag (most common)
     * Format: Printable hex characters like "02129698"
     */
    _findAsciiHexTag() {
        for (let i = 0; i <= this.buffer.length - this.tagLength; i++) {
            let isValidHex = true;
            let tagStr = '';

            for (let j = 0; j < this.tagLength; j++) {
                const byte = this.buffer[i + j];
                const char = String.fromCharCode(byte);
                
                // Check if character is valid hex (0-9, A-F, a-f)
                if (/^[0-9A-Fa-f]$/.test(char)) {
                    tagStr += char;
                } else {
                    isValidHex = false;
                    break;
                }
            }

            if (isValidHex && tagStr.length === this.tagLength) {
                // Found valid tag, remove it from buffer
                this.buffer = this.buffer.slice(i + this.tagLength);
                return tagStr.toUpperCase();
            }
        }

        return null;
    }

    /**
     * Find binary encoded tag
     * Some formats transmit raw EPC data as binary
     */
    _findBinaryTag() {
        // Look for patterns that appear to be tag data
        // This is heuristic-based and depends on your specific tag format
        
        // Example: Look for sequences with high entropy (non-zero, non-0xFF)
        for (let i = 0; i <= this.buffer.length - 6; i++) {
            // Check if this could be the start of tag data
            const slice = this.buffer.slice(i, i + 6);
            
            // Convert to hex string for easier processing
            const hexStr = slice.toString('hex').toUpperCase();
            
            // If it looks like valid EPC hex data, treat it as a tag
            if (/^[0-9A-F]{12,}$/.test(hexStr)) {
                this.buffer = this.buffer.slice(i + 6);
                return hexStr;
            }
        }

        return null;
    }

    /**
     * Find delimited tag (carriage return or line feed delimited)
     */
    _findDelimitedTag() {
        const CR = 0x0D;
        const LF = 0x0A;
        const NUL = 0x00;

        // Look for CR or LF
        let delimIndex = -1;
        for (let i = 0; i < this.buffer.length; i++) {
            if (this.buffer[i] === CR || this.buffer[i] === LF) {
                delimIndex = i;
                break;
            }
        }

        if (delimIndex > 0) {
            const tagData = this.buffer.slice(0, delimIndex);
            
            // Try to extract hex tag from the data
            const tagStr = tagData.toString('ascii').trim();
            if (/^[0-9A-Fa-f]{8,}$/.test(tagStr)) {
                this.buffer = this.buffer.slice(delimIndex + 1);
                return tagStr.toUpperCase();
            }

            // Remove the delimiter and the invalid data
            this.buffer = this.buffer.slice(delimIndex + 1);
        }

        return null;
    }

    /**
     * Get list of all connected HID devices (useful for debugging)
     */
    static listDevices() {
        const devices = HID.devices();
        console.log('\n=== Connected USB HID Devices ===');
        devices.forEach((d, index) => {
            console.log(`\n[${index}] ${d.manufacturer || 'Unknown'} - ${d.product || 'Unknown'}`);
            console.log(`    Vendor ID:  0x${(d.vendorId || 0).toString(16).toUpperCase().padStart(4, '0')}`);
            console.log(`    Product ID: 0x${(d.productId || 0).toString(16).toUpperCase().padStart(4, '0')}`);
            console.log(`    Path: ${d.path}`);
        });
        console.log('\n================================\n');
        return devices;
    }

    /**
     * Send command to reader (for advanced control)
     * Format depends on your specific reader protocol
     */
    sendCommand(command) {
        if (!this.device || !this.isConnected) {
            throw new Error('Device not connected');
        }

        try {
            this.device.write(command);
            if (this.enableLogging) {
                console.log('[Yanzeo] Command sent:', Buffer.from(command).toString('hex'));
            }
        } catch (error) {
            console.error('[Yanzeo] Failed to send command:', error.message);
            throw error;
        }
    }

    /**
     * Disconnect from device
     */
    disconnect() {
        this._cleanup();
        if (this.enableLogging) {
            console.log('[Yanzeo] Disconnected from reader');
        }
    }

    /**
     * Internal cleanup
     */
    _cleanup() {
        if (this.readInterval) {
            clearInterval(this.readInterval);
            this.readInterval = null;
        }

        if (this.device) {
            try {
                this.device.close();
            } catch (e) {
                // Device may already be closed
            }
            this.device = null;
        }

        this.isConnected = false;
    }

    /**
     * Get connection status
     */
    getStatus() {
        return {
            isConnected: this.isConnected,
            device: this.device ? 'Yanzeo SR3308' : 'None',
            bufferSize: this.buffer.length,
            parseMode: this.parseMode,
            tagLength: this.tagLength
        };
    }
}

module.exports = YanzeoSR3308Reader;
