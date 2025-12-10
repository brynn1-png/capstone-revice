// Settings page functionality
import { fetchGradeScanConfig, updateGradeScanConfig, addGradeScanConfig, deleteGradeScanConfig } from './grade-scan-config.js';

document.addEventListener('DOMContentLoaded', function() {
    initializeSettings();
});

function initializeSettings() {
    // Theme settings
    const themeSelect = document.getElementById('theme-select');
    if (themeSelect) {
        // Load current theme setting
        const savedTheme = localStorage.getItem('theme') || 'light';
        themeSelect.value = savedTheme;

        // Handle theme change
        themeSelect.addEventListener('change', function(e) {
            const selectedTheme = e.target.value;
            applyTheme(selectedTheme);
            // showNotification('Theme updated successfully!', 'success');
        });
    }

    // Auto-save toggle
    const autoSaveToggle = document.getElementById('auto-save-toggle');
    if (autoSaveToggle) {
        const savedAutoSave = localStorage.getItem('autoSave') === 'true';
        autoSaveToggle.classList.toggle('active', savedAutoSave);

        autoSaveToggle.addEventListener('click', function() {
            const isActive = autoSaveToggle.classList.contains('active');
            autoSaveToggle.classList.toggle('active', !isActive);
            localStorage.setItem('autoSave', !isActive);
            showNotification(`Auto-save ${!isActive ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    // Notifications toggle
    const notificationsToggle = document.getElementById('notifications-toggle');
    if (notificationsToggle) {
        const savedNotifications = localStorage.getItem('notifications') !== 'false'; // Default true
        notificationsToggle.classList.toggle('active', savedNotifications);

        notificationsToggle.addEventListener('click', function() {
            const isActive = notificationsToggle.classList.contains('active');
            notificationsToggle.classList.toggle('active', !isActive);
            localStorage.setItem('notifications', !isActive);
            showNotification(`Notifications ${!isActive ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    // Language select
    const languageSelect = document.getElementById('language-select');
    if (languageSelect) {
        const savedLanguage = localStorage.getItem('language') || 'en';
        languageSelect.value = savedLanguage;

        languageSelect.addEventListener('change', function(e) {
            localStorage.setItem('language', e.target.value);
            // showNotification('Language updated successfully!', 'success');
        });
    }

    // Time zone select
    const timezoneSelect = document.getElementById('timezone-select');
    if (timezoneSelect) {
        const savedTimezone = localStorage.getItem('timezone') || 'UTC';
        timezoneSelect.value = savedTimezone;

        timezoneSelect.addEventListener('change', function(e) {
            localStorage.setItem('timezone', e.target.value);
            // showNotification('Time zone updated successfully!', 'success');
        });
    }

    // RFID settings
    const sensitivitySelect = document.getElementById('sensitivity-select');
    if (sensitivitySelect) {
