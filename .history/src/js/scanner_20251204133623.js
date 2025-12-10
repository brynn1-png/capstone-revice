// RFID Scanner Module
// Handles RFID scanning and integration with Supabase database
// Note: This file uses ES6 modules, so it must be loaded with type="module" in HTML

import ApiService from './api.js';

// Wait for Supabase client to be available before initializing
function waitForSupabaseClient() {
    return new Promise((resolve) => {
        const checkClient = () => {
            if (window.supabaseClient) {
                resolve();
            } else {
                setTimeout(checkClient, 100);
            }
        };
        checkClient();
    });
}

class RFIDScanner {
    constructor() {
        this.input = null;
        this.status = null;
        this.connectionStatus = null;
        this.isConnected = false;
        this.scanTimeout = null;
        this.lastScannedTag = null;
        this.lastScanTime = 0;
    }

    // Initialize the scanner
    init() {
        console.log('Initializing RFID Scanner...');
        this.setupElements();
        this.setupEventListeners();
        this.checkConnection();
        this.startConnectionMonitoring();
    }

    // Setup DOM elements
    setupElements() {
        this.input = document.getElementById('rfidInput');
        this.status = document.getElementById('status');
        this.connectionStatus = document.getElementById('connectionStatus');

        if (!this.input) {
            console.error('RFID input element not found - creating one');
            // Create the input element if it doesn't exist
            this.input = document.createElement('input');
            this.input.type = 'text';
            this.input.id = 'rfidInput';
            this.input.style.opacity = '0';
            this.input.style.position = 'absolute';
            this.input.autocomplete = 'off';
            document.body.appendChild(this.input);
        }

        // Focus on input for immediate scanning
        this.input.focus();
    }

    // Setup event listeners
    setupEventListeners() {
        if (!this.input) return;

        // Track timing for RFID vs keyboard input detection
        this.keyTimings = [];
        this.lastKeyTime = 0;
        this.isCapturingRFID = false;

        // RFID input must always be focused for scanning - but only when not typing in legitimate inputs
        const ensureFocus = () => {
            if (this.input && document.hasFocus() && !document.hidden) {
                const activeElement = document.activeElement;
                const isLegitimateInput = activeElement && (
                    activeElement.tagName === 'INPUT' ||
                    activeElement.tagName === 'TEXTAREA' ||
                    activeElement.tagName === 'SELECT' ||
                    activeElement.contentEditable === 'true' ||
                    activeElement.closest('[contenteditable="true"]') ||
                    activeElement.closest('input') ||
                    activeElement.closest('textarea') ||
                    activeElement.closest('select')
                );

                // Only focus RFID input if user is not actively typing in a legitimate input field
                if (!isLegitimateInput) {
                    this.input.focus();
                }
            }
        };

        // Global keyboard event interception for RFID scanning
        const handleKeyDown = (e) => {
            const currentTime = Date.now();
            const timeSinceLastKey = currentTime - this.lastKeyTime;
            this.lastKeyTime = currentTime;

            // Only intercept input when NOT focused on legitimate input elements
            const activeElement = document.activeElement;
            const isLegitimateInput = activeElement && (
                activeElement.tagName === 'INPUT' ||
                activeElement.tagName === 'TEXTAREA' ||
                activeElement.tagName === 'SELECT' ||
                activeElement.contentEditable === 'true' ||
                activeElement.closest('[contenteditable="true"]') ||
                activeElement.closest('input') ||
                activeElement.closest('textarea') ||
                activeElement.closest('select')
            );

            // If user is typing in a legitimate input field, don't intercept
            if (isLegitimateInput) {
                // Reset RFID capture state when user starts typing in inputs
                this.isCapturingRFID = false;
                this.keyTimings = [];
                return; // Allow normal typing
            }

            // Track key timing to distinguish RFID from keyboard input
            this.keyTimings.push(timeSinceLastKey);

            // Keep only last 10 timings
            if (this.keyTimings.length > 10) {
                this.keyTimings.shift();
            }

            // Calculate average timing - RFID scanners send keys much faster than human typing
            const avgTiming = this.keyTimings.reduce((a, b) => a + b, 0) / this.keyTimings.length;

            // RFID input is typically very fast (< 50ms between keys), human typing is slower (> 100ms)
            const isLikelyRFID = avgTiming < 50 && this.keyTimings.length >= 3;

            // If RFID input is not focused and we detect RFID-like input, redirect to RFID input
            if (activeElement !== this.input && this.input && isLikelyRFID) {
                // Only redirect if it's alphanumeric characters (RFID tags)
                if (e.key.length === 1 && e.key.match(/[a-zA-Z0-9]/) && !e.ctrlKey && !e.altKey && !e.metaKey) {
                    e.preventDefault();
                    e.stopPropagation();

                    // Start RFID capture mode
                    if (!this.isCapturingRFID) {
                        this.isCapturingRFID = true;
                        this.input.value = ''; // Clear any previous input
                    }

                    // Append to RFID input
                    this.input.value += e.key;
                    this.input.focus();

                    // Trigger input event
                    this.input.dispatchEvent(new Event('input', { bubbles: true }));
                }
            } else if (!isLikelyRFID) {
                // If timing suggests human typing, reset RFID capture
                this.isCapturingRFID = false;
                this.keyTimings = [];
            }
        };

        // Add global keydown listener to capture RFID input anywhere
        document.addEventListener('keydown', handleKeyDown, true);

        // Ensure RFID input stays focused
        window.addEventListener('focus', () => {
            setTimeout(ensureFocus, 10);
        });

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                setTimeout(ensureFocus, 10);
            }
        });

        // Handle RFID input
        this.input.addEventListener('input', (e) => {
            this.handleScan(e.target.value.trim());
        });

        // Handle the full-screen capture overlay
        const captureOverlay = document.getElementById('rfidCapture');
        if (captureOverlay) {
            // Make overlay capture focus and redirect to RFID input
            captureOverlay.addEventListener('focus', () => {
                if (this.input) {
                    this.input.focus();
                }
            });

            // Intercept input on the overlay and redirect to RFID input
            captureOverlay.addEventListener('input', (e) => {
                const content = e.target.textContent || '';
                if (content && this.input) {
                    // Transfer content to RFID input
                    this.input.value = content;
                    this.input.dispatchEvent(new Event('input', { bubbles: true }));

                    // Clear overlay
                    e.target.textContent = '';
                }
            });

            // Keep overlay focused to capture any stray input
            const keepOverlayFocused = () => {
                if (document.activeElement !== this.input && document.activeElement !== captureOverlay) {
                    captureOverlay.focus();
                }
            };

            // Focus overlay initially and periodically
            setTimeout(() => captureOverlay.focus(), 200);
            setInterval(keepOverlayFocused, 500);
        }

        // Initial focus
        setTimeout(ensureFocus, 100);
    }

    // Handle RFID scan input
    async handleScan(tag) {
        // Take only the first 8 digits of the scanner input
        const processedTag = tag.substring(0, 8);

        // Must have at least 8 characters to process
        if (processedTag.length < 8) return;

        // Prevent rapid scanning of the same tag or partial tags
        const currentTime = Date.now();
        const timeDiff = currentTime - this.lastScanTime;

        // If same tag scanned within 60 seconds, ignore to prevent rapid duplicates
        if (this.lastScannedTag === processedTag && timeDiff < 60000) {
            console.log(`Ignoring duplicate scan for RFID ${processedTag} - too soon (${Math.round(timeDiff/1000)}s since last scan, 60s cooldown required)`);
            return;
        }

        // If it's a partial tag (shorter than previous and recent), ignore
        if (this.lastScannedTag && processedTag.length < this.lastScannedTag.length && timeDiff < 1000) {
            return;
        }

        // Clear any pending timeout
        if (this.scanTimeout) {
            clearTimeout(this.scanTimeout);
        }

        // Set timeout to process the scan after a brief delay to ensure complete tag
        this.scanTimeout = setTimeout(async () => {
            console.log('RFID scanned (first 8 digits):', processedTag);
            this.updateStatus(`Processing scan: ${processedTag}`, 'processing');

            try {
                const result = await this.insertRFIDScan(processedTag);

                if (result.success) {
                    console.log('RFID scan inserted successfully:', result);
                    this.updateStatus(`✅ RFID ${processedTag} recorded successfully!`, 'success');
                    this.playSuccessSound();

                    // Update tracking variables
                    this.lastScannedTag = processedTag;
                    this.lastScanTime = Date.now();

                    // Show scan result and auto-hide after 3 seconds
                    this.showScanResult(processedTag);
                } else {
                    throw new Error(result.error || 'Failed to save scan');
                }

            } catch (error) {
                console.error('Error saving RFID scan:', error);
                this.updateStatus(`❌ Error saving scan: ${error.message}`, 'error');
                this.playErrorSound();
            }

            // Clear input for next scan after delay
            setTimeout(() => {
                if (this.input) this.input.value = '';
                this.updateStatus('Waiting for scan...', 'waiting');
            }, 2000);
        }, 500); // Wait 500ms to ensure complete tag is received
    }

    // Insert RFID scan into Supabase rfid_scans table
    async insertRFIDScan(rfidTag) {
        if (!window.supabaseClient) {
            throw new Error('Supabase client not available');
        }

        // First, try to find the student by RFID to include their details in the scan record
        let studentData = null;
        try {
            const { data: student, error: studentError } = await ApiService.getStudentByRfid(rfidTag);
            if (studentError) {
                console.warn('Error fetching student data for RFID scan:', studentError);
            } else if (student) {
                studentData = student;
                console.log('Found student for RFID scan:', student.name);
            } else {
                console.log('No student found for RFID:', rfidTag);
            }
        } catch (studentFetchError) {
            console.warn('Failed to fetch student data for RFID scan:', studentFetchError);
        }

        // Prepare scan data with student details if available
        const scanData = {
            // Use the centralized clock API for consistent timestamps
            scanned_at: new Date().toISOString(),
            rfid_tag: rfidTag,
            // Include student details if found
            ...(studentData && {
                student_id: studentData.id,
                student_name: studentData.name,
                student_number: studentData.student_number,
                grade: studentData.grade
            })
        };

        console.log('Inserting RFID scan data:', scanData);

        const { data, error } = await window.supabaseClient
            .from('rfid_scans')
            .insert([scanData])
            .select('*'); // Add select to get the inserted data

        console.log('RFID scan insert result - data:', data, 'error:', error);

        if (error) {
            throw new Error(error.message);
        }

        // Now process attendance immediately after scan
        try {
            await this.processAttendanceForScan(rfidTag);
        } catch (attendanceError) {
            console.error('Error processing attendance for scan:', attendanceError);
            // Don't throw here - scan was successful, attendance processing failed
        }

        return { success: true, data };
    }

    // Process attendance for a scanned RFID tag
    async processAttendanceForScan(rfidTag) {
        console.log('Processing attendance for RFID:', rfidTag);

        // Find student by RFID
        const { data: student, error } = await ApiService.getStudentByRfid(rfidTag);

        if (error || !student) {
            console.log(`No student found for RFID: ${rfidTag}`);
            return;
        }

        console.log('Student found:', student.name);

        // Check if attendance already exists for today
        const today = new Date().toISOString().split('T')[0];
        const existingAttendance = await ApiService.getAttendanceByStudentAndDate(student.id, today);

        if (existingAttendance) {
            console.log(`Attendance already marked for ${student.name} today`);
            return;
        }

        // Determine attendance status based on current time
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();
        const attendanceStatus = (currentHour > 8 || (currentHour === 8 && currentMinute > 0)) ? 'late' : 'present';

        // Create attendance record
        const attendanceRecord = {
            student_id: student.id,
            rfid_tag: rfidTag,
            date: today,
            status: attendanceStatus,
            grade: student.grade || '',
            student_name: student.name
        };

        console.log('Creating attendance record:', attendanceRecord);

        // Insert attendance record
        const result = await ApiService.addAttendanceRecord(attendanceRecord);

        if (result && result.length > 0) {
            console.log(`Attendance marked successfully for ${student.name} (${attendanceStatus})`);

            // Notify other pages that attendance was updated
            localStorage.setItem('attendanceUpdated', clockAPI.unixTimestamp());

            // Send SMS notification to parent via RFID DB Server
            if (student.parent_number) {
                try {
                    console.log(`📤 Sending SMS notification to parent: ${student.parent_number}`);
                    const smsResult = await ApiService.sendSMS(student.parent_number, `Your child ${student.name} has been marked ${attendanceStatus} at school`);
                    console.log('SMS notification result:', smsResult);

                    // Also save notification record
                    const notification = {
                        student_rfid: student.rfid,
                        student_name: student.name,
                        student_id: student.id,
                        parent_phone: student.parent_number,
                        message: `Your child ${student.name} has been marked ${attendanceStatus} at school`,
                        timestamp: clockAPI.timestamp(),
                        date: clockAPI.today(),
                        status: smsResult.success ? 'sent' : 'failed'
                    };

                    const res = await ApiService.addNotificationWithHistory(notification);
                    console.log('addNotificationWithHistory result (scanner):', res);

                } catch (smsError) {
                    console.error('Error sending SMS notification:', smsError);

                    // Still save notification record even if SMS failed
                    const notification = {
                        student_rfid: student.rfid,
                        student_name: student.name,
                        student_id: student.id,
                        parent_phone: student.parent_number,
                        message: `Your child ${student.name} has been marked ${attendanceStatus} at school`,
                        timestamp: clockAPI.timestamp(),
                        date: clockAPI.today(),
                        status: 'failed'
                    };

                    try {
                        await ApiService.addNotificationWithHistory(notification);
                    } catch (notificationError) {
                        console.error('Error saving notification record:', notificationError);
                    }
                }
            } else {
                console.log(`No parent phone number for student: ${student.name}`);
            }
        } else {
            console.error('Failed to insert attendance record');
        }
    }

    // Check connection to Supabase
    async checkConnection() {
        try {
            if (!window.supabaseClient) {
                throw new Error('Supabase client not available');
            }

            // Test connection by trying to select from rfid_scans table
            const { data, error } = await window.supabaseClient
                .from('rfid_scans')
                .select('rfid_tag')
                .limit(1);

            if (error) {
                throw error;
            }

            this.isConnected = true;
            this.updateConnectionStatus(true);
            return true;
        } catch (error) {
            console.error('Connection check failed:', error);
            this.isConnected = false;
            this.updateConnectionStatus(false);
            return false;
        }
    }

    // Retry connection check with exponential backoff
    async retryConnectionCheck(maxRetries = 3) {
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const success = await this.checkConnection();
                if (success) {
                    return true;
                }
            } catch (error) {
                console.log(`Connection check attempt ${attempt} failed:`, error.message);
            }

            if (attempt < maxRetries) {
                // Exponential backoff: 1s, 2s, 4s
                const delay = Math.pow(2, attempt - 1) * 1000;
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
        return false;
    }

    // Start monitoring connection status
    startConnectionMonitoring() {
        // Check connection every 30 seconds with retry logic
        setInterval(async () => {
            const success = await this.retryConnectionCheck(3);
            if (!success) {
                console.warn('Connection monitoring: All retry attempts failed');
            }
        }, 30000);
    }

    // Update status message
    updateStatus(message, type = 'waiting') {
        if (!this.status) return;

        this.status.textContent = message;
        this.status.className = 'message';

        // Add type-specific styling
        switch (type) {
            case 'success':
                this.status.classList.add('success');
                break;
            case 'error':
                this.status.classList.add('error');
                break;
            case 'warning':
                this.status.classList.add('warning');
                break;
            case 'processing':
                // Keep default color for processing
                break;
            default:
                // Default waiting state
                break;
        }
    }

    // Update connection status indicator
    updateConnectionStatus(connected) {
        if (!this.connectionStatus) return;

        if (connected) {
            this.connectionStatus.textContent = 'Connected to Supabase';
            this.connectionStatus.className = 'connection-status connected';
        } else {
            this.connectionStatus.textContent = 'Disconnected from Supabase';
            this.connectionStatus.className = 'connection-status disconnected';
        }
    }

    // Play success sound
    playSuccessSound() {
        try {
            const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmQdBzeP0fLNfCsE');
            audio.volume = 0.3;
            audio.play().catch(e => console.log('Audio play failed:', e));
        } catch (error) {
            // Silently fail if audio not supported
        }
    }

    // Play error sound
    playErrorSound() {
        try {
            const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmQdBzeP0fLNfCsE');
            audio.volume = 0.1;
            audio.play().catch(e => console.log('Audio play failed:', e));
        } catch (error) {
            // Silently fail if audio not supported
        }
    }

    // Show scan result in the scan-result-content div
    showScanResult(rfidTag) {
        // Update main dashboard scan result
        const scanResultContent = document.getElementById('scan-result-content');
        if (scanResultContent) {
            this.updateScanResultDisplay(scanResultContent, rfidTag);
        }
    }

    // Helper method to update scan result display
    updateScanResultDisplay(container, rfidTag, isSidebar = false) {
        // Find student by RFID to show details
        ApiService.getStudentByRfid(rfidTag).then(({ data: student, error }) => {
            // Get existing elements (they should already be there from initial page load)
            let studentInfo = container.querySelector('.student-scan-info');
            let avatar = container.querySelector('.student-avatar');
            let name = container.querySelector('.student-name');
            let info = container.querySelector('.student-info');
            let timestamp = container.querySelector('.scan-timestamp');

            // If elements don't exist, create them (fallback)
            if (!studentInfo) {
                const className = isSidebar ? 'sidebar-last-scanned' : 'scan-result-content';
                container.innerHTML = `
                    <div class="student-scan-info">
                        <div class="student-avatar"></div>
                        <div class="student-details">
                            <div class="student-name"></div>
                            <div class="student-info"></div>
                            <div class="scan-timestamp"></div>
                        </div>
                    </div>
                `;
                studentInfo = container.querySelector('.student-scan-info');
                avatar = container.querySelector('.student-avatar');
                name = container.querySelector('.student-name');
                info = container.querySelector('.student-info');
                timestamp = container.querySelector('.scan-timestamp');
            }

            // Update the content
            if (error || !student) {
                // Show unknown student message
                avatar.textContent = '?';
                name.textContent = 'Unregistered RFID';
                info.innerHTML = `<span><i class="fas fa-id-card"></i> RFID: ${rfidTag}</span>`;
                timestamp.textContent = `Scanned at ${clockAPI.formattedTime12()}`;
            } else {
                // Show student details
                const avatarText = student.avatar || student.avatars || student.name.split(' ').map(n => n[0]).join('').toUpperCase();
                if (student.avatar || student.avatars) {
                    // If avatar URL exists, create an image element
                    avatar.innerHTML = `<img src="${student.avatar || student.avatars}" alt="${student.name}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;">`;
                } else {
                    // Fallback to initials
                    avatar.textContent = avatarText;
                }
                name.textContent = student.name;
                info.innerHTML = `
                    <span><i class="fas fa-graduation-cap"></i> Grade ${student.grade || 'N/A'}</span>
                    <span><i class="fas fa-id-card"></i> RFID: ${rfidTag}</span>
                `;
                timestamp.textContent = `Scanned at ${clockAPI.formattedTime12()}`;
            }

            // Make sure it's visible
            studentInfo.style.opacity = '1';

            // Auto-hide after 15 seconds by fading out (only for main dashboard, sidebar keeps it visible)
            if (!isSidebar) {
                setTimeout(() => {
                    if (studentInfo) {
                        studentInfo.style.opacity = '0';
                        studentInfo.style.transition = 'opacity 0.5s ease-out';
                    }
                }, 14500); // Start fade 0.5s before full hide (total 15s)
            }
        });
    }

    // Manual scan for testing
    manualScan(rfidTag) {
        if (this.input) {
            this.input.value = rfidTag;
            this.input.dispatchEvent(new Event('input'));
        }
    }
}

// Global RFID Scanner instance
window.RFIDScanner = new RFIDScanner();

// Initialize when DOM is ready and Supabase client is available
// Only initialize on dashboard page (where scan-result-content exists)
document.addEventListener('DOMContentLoaded', async () => {
    // Check if we're on the dashboard page
    const isDashboard = document.getElementById('scan-result-content') !== null;

    if (!isDashboard) {
        console.log('RFID Scanner: Not on dashboard page, skipping initialization');
        return;
    }

    // Wait for Supabase client to be initialized
    await waitForSupabaseClient();

    if (window.RFIDScanner) {
        window.RFIDScanner.init();
    }
});
