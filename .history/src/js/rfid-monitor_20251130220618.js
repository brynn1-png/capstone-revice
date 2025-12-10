// RFID Scanner Integration Module
// Monitors a text file for RFID scans and stores them in Supabase

import ApiService from './api.js';
import systemClock from './clock-api.js';

class RFIDMonitor {
    constructor() {
        this.scanFile = 'C:\\rfid_scans.txt'; // Default scan file location
        this.lastScanTime = systemClock.unixTimestamp();
        this.scanInterval = 1000; // Check every 1 second
        this.processedScans = new Set(); // Track processed scans to avoid duplicates
        this.isMonitoring = false;
        this.monitorInterval = null;

        // Archiving properties
        this.archiveCheckInterval = 60000; // Check every minute for archiving
        this.archiveInterval = null;
        this.lastArchiveDate = localStorage.getItem('lastArchiveDate') || null;
    }

    // Initialize the RFID monitor
    async init() {
        console.log('Initializing RFID Monitor...');
        this.loadSettings();
        this.setupFileWatcher();
        this.setupArchiveScheduler();
        this.showStatus();
    }

    // Load user settings from localStorage
    loadSettings() {
        const savedFile = localStorage.getItem('rfidScanFile');
        if (savedFile) {
            this.scanFile = savedFile;
        }
        const savedInterval = localStorage.getItem('rfidScanInterval');
        if (savedInterval) {
            this.scanInterval = parseInt(savedInterval);
        }
    }

    // Setup file monitoring
    setupFileWatcher() {
        console.log(`Monitoring file: ${this.scanFile}`);
        this.monitorInterval = setInterval(() => {
            this.checkForNewScans();
        }, this.scanInterval);
        this.isMonitoring = true;
    }

    // Check for new RFID scans in the file
    async checkForNewScans() {
        try {
            // In a real implementation, this would read from the file system
            // For web browser limitations, we'll use a simulated approach
            // or require a local server/electron app for file access

            // For now, we'll create a polling mechanism that can be extended
            const newScans = await this.readNewScans();

            for (const scan of newScans) {
                if (!this.processedScans.has(scan.rfid)) {
                    await this.processRFIDScan(scan);
                    this.processedScans.add(scan.rfid);
                }
            }
        } catch (error) {
            console.error('Error checking for RFID scans:', error);
        }
    }

    // Read new scans from the file (simulated for browser environment)
    async readNewScans() {
        // This is a placeholder - in a real implementation, you'd need:
        // 1. A local server (Node.js/Express) to read files
        // 2. Electron app for desktop file access
        // 3. File system API access

        // For demonstration, we'll return empty array
        // The actual implementation would read from the text file
        return [];
    }

    // Process an RFID scan - stores in rfid_scans table in database
    async processRFIDScan(scanData) {
        const { rfid, timestamp } = scanData;

        try {
            console.log(`Processing RFID scan: ${rfid}`);

            // Find student by RFID first to get student details
            const { data: student, error } = await ApiService.getStudentByRfid(rfid);

            if (error) {
                console.error('Error finding student by RFID:', error);
            }

            console.log('Student lookup result:', student ? `Found: ${student.name}` : 'Not found');

            // Prepare scan record with student information if found
            const scanRecord = {
                rfid_tag: rfid,
                student_id: student ? student.id : null,
                student_name: student ? student.name : null,
                student_number: student ? student.student_number : null,
                grade: student ? student.grade : null
            };

            console.log('Storing scan record:', scanRecord);

            // Store in rfid_scans table via API service
            const result = await ApiService.addRfidScan(scanRecord);

            if (result && result.length > 0) {
                console.log(`RFID scan stored successfully: ${rfid}, Student: ${student ? student.name : 'Unknown'}`);
                console.log('Scan result:', result);

                // Now process attendance immediately after storing the scan
                await this.processAttendanceForScan(rfid);
            } else {
                console.error('Failed to insert RFID scan - no result returned');
                throw new Error('Failed to insert RFID scan');
            }

        } catch (error) {
            console.error('Error storing RFID scan:', error);
        }
    }

    // Process attendance for a scanned RFID tag
    async processAttendanceForScan(rfidTag) {
        console.log('Processing attendance for RFID:', rfidTag);

        try {
            // Find student by RFID using ApiService
            const { data: student, error } = await ApiService.getStudentByRfid(rfidTag);

            if (error || !student) {
                console.log(`No student found for RFID: ${rfidTag}`);
                return;
            }

            console.log('Student found:', student.name);

            // Get today's date
            const today = systemClock.today();

            // Check if scan time is valid for this student's grade
            const scanTime = systemClock.now();
            const isValidTime = await ApiService.isValidScanTime(student.grade, scanTime);

            if (!isValidTime) {
                console.log(`Scan time ${scanTime.toLocaleTimeString()} is not valid for grade ${student.grade}`);
                this.showInvalidScanTimeNotification(student, scanTime);
                return;
            }

            // Get today's scan count for this student
            const todaysScanCount = await ApiService.getTodaysScanCount(student.id);
            console.log(`Student ${student.name} has ${todaysScanCount} scans today`);

            // Determine if this is time-in or time-out
            let scanType = 'time-in';
            let attendanceStatus = 'present';

            if (todaysScanCount >= 2) {
                console.log(`Student ${student.name} has already scanned 2 times today - rejecting additional scan`);
                this.showMaxScansReachedNotification(student);
                return;
            } else if (todaysScanCount === 1) {
                scanType = 'time-out';
                attendanceStatus = 'completed'; // Both time-in and time-out recorded
            }

            // Get scan window type (first or second)
            const scanWindowType = await ApiService.getScanWindowType(student.grade, scanTime);
            console.log(`Scan window type: ${scanWindowType}`);

            // Create attendance record in rfid_scans_history table
            const attendanceRecord = {
                student_id: student.id,
                rfid_tag: rfidTag,
                date: today,
                status: attendanceStatus,
                grade: student.grade || '',
                student_name: student.name,
                time: scanTime.toLocaleTimeString(),
                scan_type: scanType, // 'time-in' or 'time-out'
                scan_window: scanWindowType || 'standard', // 'first', 'second', or 'standard'
                timestamp: scanTime.toISOString()
            };

            console.log('Creating attendance record:', attendanceRecord);

            // Insert attendance record
            const result = await ApiService.addAttendanceRecord(attendanceRecord);

            if (result && result.length > 0) {
                console.log(`Attendance record created for ${student.name} (${scanType})`);

                // Send appropriate notification to parent
                await this.sendScanNotification(student, scanType, scanTime);

                // Update dashboard
                this.updateDashboard(student, scanType);

                // Show success notification
                this.showScanNotification(student, scanType);

            } else {
                console.error('Failed to create attendance record');
            }

        } catch (error) {
            console.error('Error processing attendance for scan:', error);
        }
    }

    // Find student by RFID tag
    async findStudentByRFID(rfid) {
        try {
            // This would integrate with your existing API
            const students = await ApiService.fetchStudents();
            return students.find(student => student.rfid === rfid);
        } catch (error) {
            console.error('Error finding student by RFID:', error);
            return null;
        }
    }

    // Mark attendance for student
    async markAttendance(student, timestamp = systemClock.timestamp()) {
        const attendanceRecord = {
            student_id: student.id,
            status: 'present',
            date: systemClock.getDateFromTimestamp(timestamp)
        };

        try {
            await ApiService.addAttendanceRecord(attendanceRecord);
        } catch (error) {
            console.error('Error marking attendance:', error);
            throw error;
        }
    }

    // Update dashboard with new attendance
    updateDashboard(student, scanType = 'present') {
        // Trigger dashboard updates if dashboard functions are available
        if (typeof window.updateAttendanceStats === 'function') {
            window.updateAttendanceStats();
        }

        // Update real-time attendance log if on dashboard
        if (document.getElementById('scan-result-content') || document.getElementById('dashboard-rfid-scans-tbody') || document.getElementById('attendance-table-body')) {
            this.addToRealtimeLog(student, scanType);
        }
    }

    // Add entry to real-time attendance log
    addToRealtimeLog(student, scanType = 'present') {
        const tableBody = document.getElementById('attendance-table-body');
        if (!tableBody) return;

        const now = systemClock.now();
        const timeString = now.toLocaleTimeString('en-GB', { hour12: false });
        const statusText = scanType === 'time-in' ? 'Time-in' : scanType === 'time-out' ? 'Time-out' : 'Present';
        const statusClass = scanType === 'time-in' ? 'status-time-in' : scanType === 'time-out' ? 'status-time-out' : 'status-present';

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${student.name}</td>
            <td>${timeString}</td>
            <td><span class="${statusClass}">${statusText}</span></td>
        `;

        // Remove empty state if present
        const emptyRow = tableBody.querySelector('.empty-state');
        if (emptyRow) {
            emptyRow.remove();
        }

        // Add new row at the top
        tableBody.insertBefore(row, tableBody.firstChild);

        // Keep only last 50 entries
        while (tableBody.children.length > 50) {
            tableBody.removeChild(tableBody.lastChild);
        }
    }

    // Show notification for successful scan
    showScanNotification(student, scanType = 'present') {
        const scanTypeText = scanType === 'time-in' ? 'Time-in' : scanType === 'time-out' ? 'Time-out' : 'Present';
        const notification = {
            type: 'success',
            title: 'RFID Scan Detected',
            message: `${student.name} - ${scanTypeText}`,
            icon: 'fas fa-check-circle'
        };

        if (typeof showNotification === 'function') {
            showNotification(notification.message);
        }

        this.playScanSound();
    }

    // Show notification for unknown RFID
    showUnknownRFIDNotification(rfid) {
        const notification = {
            type: 'warning',
            title: 'Unknown RFID Tag',
            message: `RFID ${rfid} not recognized`,
            icon: 'fas fa-exclamation-triangle'
        };

        if (typeof showNotification === 'function') {
            showNotification(notification.message);
        }
    }

    // Show notification for invalid scan time
    showInvalidScanTimeNotification(student, scanTime) {
        const timeString = scanTime.toLocaleTimeString('en-GB', { hour12: false });
        const notification = {
            type: 'warning',
            title: 'Invalid Scan Time',
            message: `${student.name} scanned at ${timeString} - outside valid hours for ${student.grade}`,
            icon: 'fas fa-exclamation-triangle'
        };

        if (typeof showNotification === 'function') {
            showNotification(notification.message);
        }
    }

    // Show notification for maximum scans reached
    showMaxScansReachedNotification(student) {
        const notification = {
            type: 'warning',
            title: 'Maximum Scans Reached',
            message: `${student.name} has already scanned 2 times today`,
            icon: 'fas fa-exclamation-triangle'
        };

        if (typeof showNotification === 'function') {
            showNotification(notification.message);
        }
    }

    // Send scan notification to parent
    async sendScanNotification(student, scanType, scanTime) {
        const scanTypeText = scanType === 'time-in' ? 'arrived at' : scanType === 'time-out' ? 'departed from' : 'was marked present at';
        const timeString = scanTime.toLocaleTimeString('en-GB', { hour12: false });

        const message = `Your child ${student.name} has ${scanTypeText} school at ${timeString}`;

        const notification = {
            student_rfid: student.rfid,
            student_name: student.name,
            student_id: student.id,
            parent_phone: student.parent_number,
            message: message,
            timestamp: systemClock.timestamp(),
            date: systemClock.today(),
            status: 'sent'
        };

        try {
            // Log notification to database first
            const res = await ApiService.addNotificationWithHistory(notification);
            console.log('Scan notification logged to database:', res);
            if (res && res.errors && res.errors.length > 0) {
                console.error('Scan notification database logging had errors:', res.errors);
            } else {
                console.log(`Scan notification logged for ${scanType}`);
            }

            // Send SMS if parent phone number is available
            if (student.parent_number && student.parent_number.trim()) {
                try {
                    console.log(`Sending SMS to ${student.parent_number} for ${student.name}`);
                    const smsResult = await ApiService.sendSMS(student.parent_number.trim(), message);
                    console.log('SMS sent successfully:', smsResult);
                } catch (smsError) {
                    console.error('Failed to send SMS, but continuing with scan processing:', smsError);
                    // Update notification status to failed if SMS failed
                    try {
                        await ApiService.addNotificationWithHistory({
                            ...notification,
                            status: 'failed'
                        });
                    } catch (updateError) {
                        console.error('Failed to update notification status:', updateError);
                    }
                }
            } else {
                console.log(`No parent phone number available for ${student.name}, skipping SMS`);
            }
        } catch (notificationError) {
            console.error('Error processing scan notification:', notificationError);
        }
    }

    // Play scan sound
    playScanSound() {
        try {
            const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmQdBzeP0fLNfCsE');
            audio.volume = 0.3;
            audio.play().catch(e => console.log('Audio play failed:', e));
        } catch (error) {
            // Silently fail if audio not supported
        }
    }

    // Show monitoring status
    showStatus() {
        const status = {
            isMonitoring: this.isMonitoring,
            scanFile: this.scanFile,
            scanInterval: this.scanInterval,
            processedScans: this.processedScans.size
        };

        console.log('RFID Monitor Status:', status);
    }

    // Configure scan file location
    setScanFile(filePath) {
        this.scanFile = filePath;
        localStorage.setItem('rfidScanFile', filePath);
        console.log(`Scan file updated to: ${filePath}`);
    }

    // Configure scan interval
    setScanInterval(interval) {
        this.scanInterval = interval;
        localStorage.setItem('rfidScanInterval', interval.toString());

        // Restart monitoring with new interval
        if (this.isMonitoring) {
            this.stopMonitoring();
            this.setupFileWatcher();
        }

        console.log(`Scan interval updated to: ${interval}ms`);
    }

    // Stop monitoring
    stopMonitoring() {
        if (this.monitorInterval) {
            clearInterval(this.monitorInterval);
            this.monitorInterval = null;
        }
        this.isMonitoring = false;
        console.log('RFID monitoring stopped');
    }

    // Start monitoring
    startMonitoring() {
        if (!this.isMonitoring) {
            this.setupFileWatcher();
            console.log('RFID monitoring started');
        }
    }

    // Manual scan input (for testing)
    async manualScan(rfid) {
        const scanData = {
            rfid: rfid,
            timestamp: systemClock.timestamp()
        };

        await this.processRFIDScan(scanData);
    }

    // Clear processed scans history
    clearProcessedScans() {
        this.processedScans.clear();
        console.log('Processed scans history cleared');
    }

    // Setup automatic archiving scheduler
    setupArchiveScheduler() {
        console.log('Setting up RFID scans archiving scheduler...');

        // Check immediately on startup
        this.checkAndRunArchiving();

        // Then check every minute
        this.archiveInterval = setInterval(() => {
            this.checkAndRunArchiving();
        }, this.archiveCheckInterval);

        console.log('Archiving scheduler started - will check daily at 12 AM');

        // Log scheduler status for debugging
        console.log('[Scheduler] Archive scheduler initialized:', {
            checkInterval: this.archiveCheckInterval,
            lastArchiveDate: this.lastArchiveDate,
            currentTime: new Date().toISOString()
        });
    }

    // Check if it's time to run archiving (12 AM) and hasn't been done today
    checkAndRunArchiving() {
        try {
            const now = systemClock.now();
            const currentDate = systemClock.today(); // YYYY-MM-DD format
            const currentHour = now.getHours();
            const currentMinute = now.getMinutes();

            console.log(`[Archive Check] Current time: ${now.toISOString()}, Hour: ${currentHour}, Minute: ${currentMinute}, Date: ${currentDate}, Last Archive Date: ${this.lastArchiveDate}`);

            // Check if it's time to archive (12 AM midnight window: 11:55 PM to 12:05 AM)
            // This provides a 10-minute window to catch archiving even if the exact timing is off
            const isMidnightWindow = (currentHour === 23 && currentMinute >= 55) || (currentHour === 0 && currentMinute <= 5);

            if (isMidnightWindow && this.lastArchiveDate !== currentDate) {
                console.log('Time to archive RFID scans (within midnight window)...');
                this.runArchiving();
            } else if (isMidnightWindow && this.lastArchiveDate === currentDate) {
                console.log('Archiving already completed today, skipping...');
            } else {
                // Only log non-midnight hours occasionally to avoid spam
                if (currentMinute === 0) { // Log once per hour
                    console.log(`Not time for archiving yet. Current hour: ${currentHour}, waiting for midnight window.`);
                }
            }
        } catch (error) {
            console.error('[Archive Check] Error during archiving check:', error);
        }
    }

    // Run the archiving process
    async runArchiving() {
        try {
            console.log('Starting scheduled RFID scans processing and clearing...');

            // Process all unprocessed RFID scans into attendance records
            const processResult = await ApiService.processAllRfidScansToAttendance();
            console.log('RFID scan processing result:', processResult);

            // Clear all processed RFID scans
            const clearResult = await ApiService.clearProcessedRfidScans();
            console.log('RFID scan clearing result:', clearResult);

            // Update last archive date
            const today = systemClock.today();
            this.lastArchiveDate = today;
            localStorage.setItem('lastArchiveDate', today);

            // Show notification if available
            if (typeof showNotification === 'function') {
                const processed = processResult.processed || 0;
                const deleted = clearResult.deleted || 0;
                showNotification(`Processed ${processed} RFID scans to attendance, cleared ${deleted} processed scans`);
            }

        } catch (error) {
            console.error('Error during scheduled processing and clearing:', error);
        }
    }

    // Manual trigger for archiving (for testing or admin purposes)
    async manualArchive() {
        console.log('Manual archiving triggered...');
        await this.runArchiving();
    }
}

// Global RFID Monitor instance
window.RFIDMonitor = new RFIDMonitor();

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    if (window.RFIDMonitor) {
        window.RFIDMonitor.init();
    }
});

export default RFIDMonitor;
