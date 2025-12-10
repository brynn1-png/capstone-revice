// Centralized Clock API for RFID Attendance System
// Provides a single, authoritative time source for all components
// This API ensures consistent timestamps across the entire application

class ClockAPI {
    constructor() {
        // Check if localStorage is available (browser environment)
        this.hasLocalStorage = typeof localStorage !== 'undefined';
        this.timezone = (this.hasLocalStorage ? localStorage.getItem('timezone') : null) || 'Asia/Manila'; // UTC +8 for Philippines
        this.serverTimeOffset = 8 * 60 * 60 * 1000; // Philippine timezone offset: +8 hours in milliseconds
        this.lastSyncTime = 0;
        this.syncInterval = 5 * 60 * 1000; // Sync every 5 minutes
        this.isInitialized = false;

        // Initialize immediately
        this.initialize();
    }

    // Initialize the clock API
    async initialize() {
        try {
            // Only use local time, no server sync
            this.isInitialized = true;
            console.log('[ClockAPI] Initialized with timezone:', this.timezone);
        } catch (error) {
            console.warn('[ClockAPI] Failed to sync with server, using local time:', error);
            this.isInitialized = true; // Still mark as initialized to use local time
        }
    }

    // Server sync removed; only local time is used

    // Get current time (local time without offset)
    now() {
        return new Date();
    }

    // Get current timestamp in ISO format (UTC)
    timestamp() {
        return this.now().toISOString();
    }

    // Get current date in YYYY-MM-DD format
    today() {
        return this.now().toISOString().split('T')[0];
    }

    // Get current time in HH:MM:SS format
    currentTime() {
        return this.now().toTimeString().split(' ')[0];
    }

    // Get formatted date and time for display
    formattedDateTime(options = {}) {
        const defaultOptions = {
            timeZone: 'Asia/Manila',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        };

        return this.now().toLocaleString('en-PH', { ...defaultOptions, ...options });
    }

    // Get time in 24-hour format for display
    formattedTime24() {
        return this.now().toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour12: false });
    }

    // Get time in 12-hour format for display
    formattedTime12() {
        return this.now().toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour12: true });
    }

    // Convert timestamp to local timezone for display
    formatTimestamp(timestamp, options = {}) {
        if (!timestamp) return '';

        // Apply server time offset to the timestamp before formatting
        const date = new Date(new Date(timestamp).getTime() + this.serverTimeOffset);
        const defaultOptions = {
            timeZone: 'Asia/Manila',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        };

        return date.toLocaleString('en-PH', { ...defaultOptions, ...options });
    }

    // Get date from timestamp
    getDateFromTimestamp(timestamp) {
        return new Date(timestamp).toISOString().split('T')[0];
    }

    // Get time from timestamp
    getTimeFromTimestamp(timestamp) {
        return new Date(timestamp).toTimeString().split(' ')[0];
    }

    // Update timezone
    updateTimezone(timezone) {
        this.timezone = timezone;
        localStorage.setItem('timezone', timezone);
        console.log('[ClockAPI] Timezone updated to:', timezone);
    }

    // Get current timezone
    getTimezone() {
        return this.timezone;
    }

    // Check if current time is within school hours
    isSchoolHours() {
        const now = this.now();
        const hour = now.getHours();
        // School hours: 7 AM to 6 PM
        return hour >= 7 && hour <= 18;
    }

    // Determine attendance status based on current time
    getAttendanceStatus() {
        const now = this.now();
        const hour = now.getHours();
        const minute = now.getMinutes();

        // Before 8:00 AM: Present
        if (hour < 8) return 'present';
        // 8:00 AM to 8:30 AM: Late
        if (hour === 8 && minute <= 30) return 'late';
        // After 8:30 AM: Absent (but we'll still mark as present for RFID scans)
        return 'present'; // RFID scan indicates presence regardless of time
    }

    // Get Unix timestamp (milliseconds since epoch)
    unixTimestamp() {
        return this.now().getTime();
    }

    // Create a delay/promise for timing operations
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Format duration between two timestamps
    formatDuration(startTime, endTime) {
        const start = new Date(startTime);
        const end = new Date(endTime);
        const diffMs = end - start;
        const diffMins = Math.floor(diffMs / 60000);

        if (diffMins < 60) {
            return `${diffMins} minutes`;
        } else {
            const hours = Math.floor(diffMins / 60);
            const mins = diffMins % 60;
            return `${hours}h ${mins}m`;
        }
    }

    // Get clock status for debugging
    getStatus() {
        return {
            timezone: this.timezone,
            serverTimeOffset: this.serverTimeOffset,
            lastSyncTime: this.lastSyncTime,
            isInitialized: this.isInitialized,
            currentTime: this.now().toISOString(),
            localTime: new Date().toISOString()
        };
    }
}

// Global ClockAPI instance
const clockAPI = new ClockAPI();

// Make globally available
if (typeof window !== 'undefined') {
    window.ClockAPI = clockAPI;
}

export default clockAPI;
