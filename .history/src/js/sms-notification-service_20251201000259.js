import ApiService from './api.js';

/**
 * SMS Notification Service
 * Handles SMS notifications for RFID scans and attendance events
 */
class SMSNotificationService {
    constructor() {
        this.isEnabled = true;
        this.maxRetries = 3;
        this.retryDelay = 1000; // 1 second
    }

    /**
     * Send SMS notification for RFID scan
     * @param {Object} student - Student object
     * @param {string} scanType - 'time-in' or 'time-out'
     * @param {Date} scanTime - Scan timestamp
     * @param {Object} scanData - Additional scan data
     */
    async sendScanNotification(student, scanType, scanTime, scanData = {}) {
        if (!this.isEnabled) {
            console.log('SMS notifications are disabled');
            return { success: false, reason: 'disabled' };
        }

        if (!student || !student.parent_number) {
            console.log(`No parent phone number available for student ${student?.name || 'Unknown'}`);
            return { success: false, reason: 'no_phone' };
        }

        const scanTypeText = scanType === 'time-in' ? 'arrived at' : scanType === 'time-out' ? 'departed from' : 'was marked present at';
        const timeString = scanTime.toLocaleTimeString('en-GB', { hour12: false });

        const message = `Your child ${student.name} has ${scanTypeText} school at ${timeString}`;

        const notification = {
            student_rfid: student.rfid,
            student_name: student.name,
            student_id: student.id,
            parent_phone: student.parent_number,
            message: message,
            timestamp: scanTime.toISOString(),
            date: scanTime.toISOString().split('T')[0],
            status: 'pending',
            scan_type: scanType,
            grade: student.grade,
            student_number: student.student_number
        };

        try {
            // Log notification to database first
            const logResult = await ApiService.addNotificationWithHistory(notification);
            console.log('Scan notification logged to database:', logResult);

            if (logResult && logResult.errors && logResult.errors.length > 0) {
                console.error('Scan notification database logging had errors:', logResult.errors);
                return { success: false, reason: 'db_error', errors: logResult.errors };
            }

            // Send SMS with retry logic
            const smsResult = await this.sendSMSWithRetry(student.parent_number.trim(), message, scanData.scanId);

            if (smsResult.success) {
                console.log(`SMS sent successfully to ${student.parent_number} for ${student.name}`);
                return { success: true, messageId: smsResult.messageId };
            } else {
                console.error('Failed to send SMS:', smsResult.error);
                // Update notification status to failed
                try {
                    await ApiService.addNotificationWithHistory({
                        ...notification,
                        status: 'failed',
                        error_message: smsResult.error
                    });
                } catch (updateError) {
                    console.error('Failed to update notification status:', updateError);
                }
                return { success: false, reason: 'sms_failed', error: smsResult.error };
            }

        } catch (error) {
            console.error('Error processing scan notification:', error);
            return { success: false, reason: 'processing_error', error: error.message };
        }
    }

    /**
     * Send SMS with retry logic
     * @param {string} phoneNumber - Phone number to send to
     * @param {string} message - SMS message
     * @param {number} scanId - Optional scan ID for tracking
     */
    async sendSMSWithRetry(phoneNumber, message, scanId = null) {
        let lastError = null;

        for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
            try {
                console.log(`SMS attempt ${attempt}/${this.maxRetries} to ${phoneNumber}`);

                const result = await ApiService.sendSMS(phoneNumber, message);

                // Update SMS notification status in database if scanId provided
                if (scanId && result.success !== false) {
                    await ApiService.updateSmsNotificationStatus(scanId, 'sent');
                }

                return {
                    success: true,
                    messageId: result.id || result.messageId,
                    attempt: attempt
                };

            } catch (error) {
                lastError = error;
                console.error(`SMS attempt ${attempt} failed:`, error);

                // Update SMS notification status to failed if scanId provided
                if (scanId) {
                    await ApiService.updateSmsNotificationStatus(scanId, 'failed', error.message);
                }

                // Wait before retry (except on last attempt)
                if (attempt < this.maxRetries) {
                    await this.delay(this.retryDelay * attempt); // Exponential backoff
                }
            }
        }

        return {
            success: false,
            error: lastError?.message || 'Max retries exceeded',
            attempts: this.maxRetries
        };
    }

    /**
     * Send bulk SMS notifications
     * @param {Array} notifications - Array of notification objects
     */
    async sendBulkNotifications(notifications) {
        const results = [];

        for (const notification of notifications) {
            try {
                const result = await this.sendScanNotification(
                    notification.student,
                    notification.scanType,
                    notification.scanTime,
                    notification.scanData
                );
                results.push({
                    studentId: notification.student.id,
                    success: result.success,
                    reason: result.reason,
                    error: result.error
                });
            } catch (error) {
                results.push({
                    studentId: notification.student.id,
                    success: false,
                    reason: 'exception',
                    error: error.message
                });
            }

            // Small delay between bulk sends to avoid overwhelming the SMS service
            await this.delay(500);
        }

        return results;
    }

    /**
     * Enable or disable SMS notifications
     * @param {boolean} enabled - Whether to enable SMS notifications
     */
    setEnabled(enabled) {
        this.isEnabled = enabled;
        console.log(`SMS notifications ${enabled ? 'enabled' : 'disabled'}`);
    }

    /**
     * Configure retry settings
     * @param {number} maxRetries - Maximum number of retry attempts
     * @param {number} retryDelay - Delay between retries in milliseconds
     */
    configureRetries(maxRetries, retryDelay) {
        this.maxRetries = maxRetries;
        this.retryDelay = retryDelay;
        console.log(`SMS retry configuration updated: ${maxRetries} retries, ${retryDelay}ms delay`);
    }

    /**
     * Utility method for delays
     * @param {number} ms - Milliseconds to delay
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get SMS notification statistics
     */
    async getStatistics() {
        try {
            const notifications = await ApiService.fetchNotifications();
            const stats = {
                total: notifications.length,
                sent: notifications.filter(n => n.status === 'sent').length,
                failed: notifications.filter(n => n.status === 'failed').length,
                pending: notifications.filter(n => n.status === 'pending').length
            };
            return stats;
        } catch (error) {
            console.error('Error fetching SMS statistics:', error);
            return { error: error.message };
        }
    }
}

// Create and export singleton instance
const smsNotificationService = new SMSNotificationService();
export default smsNotificationService;
