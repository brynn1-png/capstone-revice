// Settings page functionality
import { fetchGradeScanConfig, updateGradeScanConfig, addGradeScanConfig, deleteGradeScanConfig } from './grade-scan-config.js';

document.addEventListener('DOMContentLoaded', function() {
    // Check if user has admin role, redirect if not
    if (!window.hasRole || !window.hasRole('admin')) {
        alert('Access denied. Admin privileges required.');
        window.location.href = 'dashboard.html';
        return;
    }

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
        const savedSensitivity = localStorage.getItem('rfidSensitivity') || 'medium';
        sensitivitySelect.value = savedSensitivity;

        sensitivitySelect.addEventListener('change', function(e) {
            localStorage.setItem('rfidSensitivity', e.target.value);
            // showNotification('RFID sensitivity updated!', 'success');
        });
    }

    const autoScanToggle = document.getElementById('auto-scan-toggle');
    if (autoScanToggle) {
        const savedAutoScan = localStorage.getItem('autoScan') !== 'false'; // Default true
        autoScanToggle.classList.toggle('active', savedAutoScan);

        autoScanToggle.addEventListener('click', function() {
            const isActive = autoScanToggle.classList.contains('active');
            autoScanToggle.classList.toggle('active', !isActive);
            localStorage.setItem('autoScan', !isActive);
            showNotification(`Auto-scan ${!isActive ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    const scanFeedbackToggle = document.getElementById('scan-feedback-toggle');
    if (scanFeedbackToggle) {
        const savedScanFeedback = localStorage.getItem('scanFeedback') !== 'false'; // Default true
        scanFeedbackToggle.classList.toggle('active', savedScanFeedback);

        scanFeedbackToggle.addEventListener('click', function() {
            const isActive = scanFeedbackToggle.classList.contains('active');
            scanFeedbackToggle.classList.toggle('active', !isActive);
            localStorage.setItem('scanFeedback', !isActive);
            showNotification(`Scan feedback ${!isActive ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    // Compact mode toggle
    const compactModeToggle = document.getElementById('compact-mode-toggle');
    if (compactModeToggle) {
        const savedCompactMode = localStorage.getItem('compactMode') === 'true';
        compactModeToggle.classList.toggle('active', savedCompactMode);

        compactModeToggle.addEventListener('click', function() {
            const isActive = compactModeToggle.classList.contains('active');
            compactModeToggle.classList.toggle('active', !isActive);
            localStorage.setItem('compactMode', !isActive);
            showNotification(`Compact mode ${!isActive ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    // Data backup toggle
    const backupToggle = document.getElementById('backup-toggle');
    if (backupToggle) {
        const savedBackup = localStorage.getItem('autoBackup') !== 'false'; // Default true
        backupToggle.classList.toggle('active', savedBackup);

        backupToggle.addEventListener('click', function() {
            const isActive = backupToggle.classList.contains('active');
            backupToggle.classList.toggle('active', !isActive);
            localStorage.setItem('autoBackup', !isActive);
            showNotification(`Auto backup ${!isActive ? 'enabled' : 'disabled'}`, 'info');
        });
    }

    // Data retention select
    const retentionSelect = document.getElementById('retention-select');
    if (retentionSelect) {
        const savedRetention = localStorage.getItem('dataRetention') || '2years';
        retentionSelect.value = savedRetention;

        retentionSelect.addEventListener('change', function(e) {
            localStorage.setItem('dataRetention', e.target.value);
            // showNotification('Data retention policy updated!', 'success');
        });
    }

    // Save settings button
    const saveSettingsBtn = document.getElementById('save-settings-btn');
    if (saveSettingsBtn) {
        saveSettingsBtn.addEventListener('click', function() {
            // Collect all current settings
            const settings = {
                theme: document.getElementById('theme-select')?.value || 'light',
                autoSave: document.getElementById('auto-save-toggle')?.classList.contains('active'),
                notifications: document.getElementById('notifications-toggle')?.classList.contains('active'),
                language: document.getElementById('language-select')?.value || 'en',
                timezone: document.getElementById('timezone-select')?.value || 'UTC',
                rfidSensitivity: document.getElementById('sensitivity-select')?.value || 'medium',
                autoScan: document.getElementById('auto-scan-toggle')?.classList.contains('active'),
                scanFeedback: document.getElementById('scan-feedback-toggle')?.classList.contains('active'),
                compactMode: document.getElementById('compact-mode-toggle')?.classList.contains('active'),
                autoBackup: document.getElementById('backup-toggle')?.classList.contains('active'),
                dataRetention: document.getElementById('retention-select')?.value || '2years'
            };

            // Save all settings to localStorage
            Object.keys(settings).forEach(key => {
                localStorage.setItem(key, settings[key]);
            });

            // Apply theme immediately
            applyTheme(settings.theme);

            // Show success notification
            // showNotification('All settings saved successfully!', 'success');

            // Add visual feedback to button
            saveSettingsBtn.innerHTML = '<i class="fas fa-check"></i> Saved!';
            saveSettingsBtn.style.background = 'linear-gradient(135deg, #059669, #047857)';
            setTimeout(() => {
                saveSettingsBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
                saveSettingsBtn.style.background = 'linear-gradient(135deg, var(--success-color), #059669)';
            }, 2000);
        });
    }

    // Clear RFID scans and SMS button
    const clearRfidScansBtn = document.getElementById('clear-rfid-scans-btn');
    if (clearRfidScansBtn) {
        clearRfidScansBtn.addEventListener('click', async function() {
            if (confirm('Are you sure you want to delete all data from the RFID scans and SMS tables? This action cannot be undone!')) {
                try {
                    clearRfidScansBtn.disabled = true;
                    clearRfidScansBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Clearing...';

                    // Import ApiService dynamically
                    const { default: ApiService } = await import('../js/api.js');

                    const result = await ApiService.clearAllRfidScans();

                    if (result.success) {
                        showNotification(result.message, 'success');
                    } else {
                        showNotification(`Error: ${result.message}`, 'error');
                    }
                } catch (error) {
                    console.error('Error clearing RFID scans and SMS:', error);
                    showNotification('Failed to clear RFID scans and SMS', 'error');
                } finally {
                    clearRfidScansBtn.disabled = false;
                    clearRfidScansBtn.innerHTML = '<i class="fas fa-trash"></i> Clear RFID Scans & SMS';
                }
            }
        });
    }

    // Reset App Data button
    const resetAppDataBtn = document.getElementById('reset-app-data-btn');
    if (resetAppDataBtn) {
        resetAppDataBtn.addEventListener('click', async function() {
            if (confirm('Are you sure you want to reset all application data? This will delete all current students, users, and settings and restore the default values. This action cannot be undone!')) {
                try {
                    resetAppDataBtn.disabled = true;
                    resetAppDataBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Resetting...';

                    // Clear localStorage keys
                    const keys = ['app.users', 'app.students', 'app.grade_scan_config', 'app.attendance', 'app.sms_history', 'app.notifications', 'isLoggedIn', 'username', 'userRole', 'loginTime'];
                    keys.forEach(key => localStorage.removeItem(key));

                    // Import and re-initialize
                    const { initializeMockData } = await import('./static-data.js');
                    initializeMockData();

                    showNotification('Application data has been reset to defaults.', 'success');
                    
                    // Redirect to login after a short delay
                    setTimeout(() => {
                        window.location.href = 'login.html';
                    }, 2000);

                } catch (error) {
                    console.error('Error resetting application data:', error);
                    showNotification('Failed to reset application data', 'error');
                } finally {
                    resetAppDataBtn.disabled = false;
                    resetAppDataBtn.innerHTML = '<i class="fas fa-undo"></i> Reset to Defaults';
                }
            }
        });
    }


    // Initialize grade scan configuration
    initializeGradeScanConfig();

    // Initialize teacher registration
    initializeTeacherRegistration();

    // Initialize teachers table
    initializeTeachersTable();
}

async function initializeGradeScanConfig() {
    const gradeConfigContainer = document.getElementById('grade-scan-config-container');
    if (!gradeConfigContainer) return;

    try {
        // Load existing configurations
        await loadGradeScanConfigs();

        // Add new grade button
        const addGradeBtn = document.getElementById('add-grade-config-btn');
        if (addGradeBtn) {
            addGradeBtn.addEventListener('click', () => showGradeConfigModal());
        }

    } catch (error) {
        console.error('Error initializing grade scan config:', error);
        showNotification('Failed to load grade scan configurations', 'error');
    }
}

async function loadGradeScanConfigs() {
    const container = document.getElementById('grade-config-list');
    if (!container) return;

    try {
        const configs = await fetchGradeScanConfig();

        container.innerHTML = '';

        if (configs.length === 0) {
            container.innerHTML = '<p class="no-configs">No grade scan configurations found. Add your first configuration below.</p>';
            return;
        }

        configs.forEach(config => {
            const configItem = createGradeConfigItem(config);
            container.appendChild(configItem);
        });

    } catch (error) {
        console.error('Error loading grade scan configs:', error);
        container.innerHTML = '<p class="error">Failed to load configurations</p>';
    }
}

function createGradeConfigItem(config) {
    const item = document.createElement('div');
    item.className = 'grade-config-item';
    item.innerHTML = `
        <div class="grade-config-header">
            <h4>${config.grade}</h4>
            <div class="config-actions">
                <button class="btn-edit" data-id="${config.id}">
                    <i class="fas fa-edit"></i> Edit
                </button>
                <button class="btn-delete" data-id="${config.id}">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        </div>
        <div class="grade-config-details">
            <div class="time-slot">
                <strong>First Scan:</strong> ${formatTime(config.first_scan_start)} - ${formatTime(config.first_scan_end)}
            </div>
            <div class="time-slot">
                <strong>Second Scan:</strong> ${formatTime(config.second_scan_start)} - ${formatTime(config.second_scan_end)}
            </div>
        </div>
    `;

    // Add event listeners
    const editBtn = item.querySelector('.btn-edit');
    const deleteBtn = item.querySelector('.btn-delete');

    editBtn.addEventListener('click', () => showGradeConfigModal(config));
    deleteBtn.addEventListener('click', () => deleteGradeConfig(config.id, config.grade));

    return item;
}

function formatTime(timeString) {
    if (!timeString) return 'Not set';
    // Assuming time is in HH:MM format
    return timeString;
}

function showGradeConfigModal(config = null) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content grade-config-modal">
            <div class="modal-header">
                <h3>${config ? 'Edit' : 'Add'} Grade Scan Configuration</h3>
                <button class="modal-close">&times;</button>
            </div>
            <div class="modal-body">
                <form id="grade-config-form">
                    <div class="form-group">
                        <label for="config-grade">Grade:</label>
                        <input type="text" id="config-grade" required
                               value="${config ? config.grade : ''}" placeholder="e.g., Grade 1, Kinder">
                    </div>

                    <div class="scan-times-section">
                        <h4>First Scan Period</h4>
                        <div class="time-inputs">
                            <div class="form-group">
                                <label for="first-start">Start Time:</label>
                                <input type="time" id="first-start" value="${config ? config.first_scan_start : ''}">
                            </div>
                            <div class="form-group">
                                <label for="first-end">End Time:</label>
                                <input type="time" id="first-end" value="${config ? config.first_scan_end : ''}">
                            </div>
                        </div>
                    </div>

                    <div class="scan-times-section">
                        <h4>Second Scan Period</h4>
                        <div class="time-inputs">
                            <div class="form-group">
                                <label for="second-start">Start Time:</label>
                                <input type="time" id="second-start" value="${config ? config.second_scan_start : ''}">
                            </div>
                            <div class="form-group">
                                <label for="second-end">End Time:</label>
                                <input type="time" id="second-end" value="${config ? config.second_scan_end : ''}">
                            </div>
                        </div>
                    </div>


                </form>
            </div>
            <div class="modal-footer">
                <button class="btn-cancel">Cancel</button>
                <button class="btn-save">${config ? 'Update' : 'Add'} Configuration</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    modal.style.display = 'block';

    // Event listeners
    const closeBtn = modal.querySelector('.modal-close');
    const cancelBtn = modal.querySelector('.btn-cancel');
    const saveBtn = modal.querySelector('.btn-save');

    const closeModal = () => document.body.removeChild(modal);

    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);

    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    saveBtn.addEventListener('click', async () => {
        const formData = getFormData();
        if (formData) {
            await saveGradeConfig(formData, config);
            closeModal();
        }
    });
}

function getFormData() {
    const gradeInput = document.getElementById('config-grade');
    const firstStartInput = document.getElementById('first-start');
    const firstEndInput = document.getElementById('first-end');
    const secondStartInput = document.getElementById('second-start');
    const secondEndInput = document.getElementById('second-end');

    if (!gradeInput || !firstStartInput || !firstEndInput || !secondStartInput || !secondEndInput) {
        showNotification('Form elements not found', 'error');
        return null;
    }

    const grade = gradeInput.value.trim();
    const firstStart = firstStartInput.value;
    const firstEnd = firstEndInput.value;
    const secondStart = secondStartInput.value;
    const secondEnd = secondEndInput.value;

    if (!grade) {
        showNotification('Please enter a grade name', 'error');
        return null;
    }

    return {
        grade,
        first_scan_start: firstStart,
        first_scan_end: firstEnd,
        second_scan_start: secondStart,
        second_scan_end: secondEnd
    };
}

async function saveGradeConfig(formData, existingConfig) {
    try {
        let result;
        if (existingConfig) {
            result = await updateGradeScanConfig(existingConfig.id, formData);
        } else {
            result = await addGradeScanConfig(formData);
        }

        if (result && result.length > 0) {
            showNotification(`Grade ${formData.grade} configuration ${existingConfig ? 'updated' : 'added'} successfully`, 'success');
            await loadGradeScanConfigs();
        } else {
            throw new Error('No data returned from save operation');
        }

    } catch (error) {
        console.error('Error saving grade config:', error);
        showNotification(`Failed to ${existingConfig ? 'update' : 'add'} configuration`, 'error');
    }
}

async function deleteGradeConfig(configId, grade) {
    if (!confirm(`Are you sure you want to delete the configuration for Grade ${grade}?`)) {
        return;
    }

    try {
        const result = await deleteGradeScanConfig(configId);

        if (result && result.length > 0) {
            showNotification(`Grade ${grade} configuration deleted successfully`, 'success');
            await loadGradeScanConfigs();
        } else {
            throw new Error('No data returned from delete operation');
        }

    } catch (error) {
        console.error('Error deleting grade config:', error);
        showNotification('Failed to delete configuration', 'error');
    }
}

function applyTheme(theme) {
    if (theme === 'auto') {
        // Detect system preference
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        theme = prefersDark ? 'dark' : 'light';
    }

    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);

    // Update theme toggle icons
    updateThemeIcon(theme);
}

function updateThemeIcon(theme) {
    // Update header theme toggle
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        const icon = themeToggle.querySelector('i');
        if (icon) {
            icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
    }

    // Update sidebar theme toggle
    const sidebarThemeToggle = document.getElementById('sidebar-theme-toggle');
    if (sidebarThemeToggle) {
        const sidebarIcon = sidebarThemeToggle.querySelector('i');
        if (sidebarIcon) {
            sidebarIcon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
    }
}

function initializeTeachersTable() {
    const tableBody = document.getElementById('teachers-table-body');
    if (!tableBody) return;

    loadTeachersTable();
}

async function loadTeachersTable() {
    const tableBody = document.getElementById('teachers-table-body');
    if (!tableBody) return;

    try {
        const { fetchUsersByRole } = await import('./auth.js');
        const teachers = await fetchUsersByRole('teacher');

        tableBody.innerHTML = '';

        if (teachers.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="4" class="no-teachers">No teachers registered yet</td></tr>';
            return;
        }

        teachers.forEach(teacher => {
            const row = createTeacherRow(teacher);
            tableBody.appendChild(row);
        });

    } catch (error) {
        console.error('Error loading teachers table:', error);
        tableBody.innerHTML = '<tr><td colspan="4" class="error">Failed to load teachers</td></tr>';
    }
}

function createTeacherRow(teacher) {
    const row = document.createElement('tr');

    const createdDate = new Date(teacher.created_at).toLocaleDateString();

    row.innerHTML = `
        <td>${teacher.username}</td>
        <td>${teacher.role}</td>
        <td>${createdDate}</td>
        <td>
            <button class="btn-edit-teacher" data-id="${teacher.id}">
                <i class="fas fa-edit"></i> Edit
            </button>
            <button class="btn-delete-teacher" data-id="${teacher.id}">
                <i class="fas fa-trash"></i> Delete
            </button>
        </td>
    `;

    // Add event listeners
    const editBtn = row.querySelector('.btn-edit-teacher');
    const deleteBtn = row.querySelector('.btn-delete-teacher');

    editBtn.addEventListener('click', () => showEditTeacherModal(teacher));
    deleteBtn.addEventListener('click', () => deleteTeacher(teacher.id, teacher.username));

    return row;
}

function initializeTeacherRegistration() {
    const registerTeacherBtn = document.getElementById('register-teacher-btn');
    if (registerTeacherBtn) {
        registerTeacherBtn.addEventListener('click', () => showTeacherRegistrationModal());
    }
}

function showTeacherRegistrationModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content teacher-registration-modal">
            <div class="modal-header">
                <h3>Register New Teacher</h3>
                <button class="modal-close">&times;</button>
            </div>
            <div class="modal-body">
                <form id="teacher-registration-form">
                    <div class="form-group">
                        <label for="teacher-username">Username:</label>
                        <input type="text" id="teacher-username" required placeholder="Enter teacher's username">
                    </div>
                    <div class="form-group">
                        <label for="teacher-password">Password:</label>
                        <input type="password" id="teacher-password" required placeholder="Enter teacher's password">
                    </div>
                </form>
            </div>
            <div class="modal-footer">
                <button class="btn-cancel">Cancel</button>
                <button class="btn-save">Register Teacher</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    modal.style.display = 'block';

    // Event listeners
    const closeBtn = modal.querySelector('.modal-close');
    const cancelBtn = modal.querySelector('.btn-cancel');
    const saveBtn = modal.querySelector('.btn-save');

    const closeModal = () => document.body.removeChild(modal);

    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);

    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    saveBtn.addEventListener('click', async () => {
        const username = document.getElementById('teacher-username').value.trim();
        const password = document.getElementById('teacher-password').value.trim();

        if (!username || !password) {
            showNotification('Please fill in all fields', 'error');
            return;
        }

        try {
            const result = await window.registerUser(username, password, 'teacher');
            if (result.success) {
                showNotification('Teacher registered successfully!', 'success');
                closeModal();
                // Reload the teachers table
                loadTeachersTable();
            } else {
                showNotification(`Registration failed: ${result.error}`, 'error');
            }
        } catch (error) {
            showNotification(`Error: ${error.message}`, 'error');
        }
    });
}

function showEditTeacherModal(teacher) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content teacher-registration-modal">
            <div class="modal-header">
                <h3>Edit Teacher</h3>
                <button class="modal-close">&times;</button>
            </div>
            <div class="modal-body">
                <form id="edit-teacher-form">
                    <div class="form-group">
                        <label for="edit-teacher-username">Username:</label>
                        <input type="text" id="edit-teacher-username" required value="${teacher.username}" placeholder="Enter teacher's username">
                    </div>
                    <div class="form-group">
                        <label for="edit-teacher-password">New Password (leave empty to keep current):</label>
                        <input type="password" id="edit-teacher-password" placeholder="Enter new password">
                    </div>
                </form>
            </div>
            <div class="modal-footer">
                <button class="btn-cancel">Cancel</button>
                <button class="btn-save">Update Teacher</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    modal.style.display = 'block';

    // Event listeners
    const closeBtn = modal.querySelector('.modal-close');
    const cancelBtn = modal.querySelector('.btn-cancel');
    const saveBtn = modal.querySelector('.btn-save');

    const closeModal = () => document.body.removeChild(modal);

    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);

    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    saveBtn.addEventListener('click', async () => {
        const username = document.getElementById('edit-teacher-username').value.trim();
        const password = document.getElementById('edit-teacher-password').value.trim();

        if (!username) {
            showNotification('Username is required', 'error');
            return;
        }

        try {
            const updates = { username };
            if (password) {
                // Note: In a real app, you'd hash the password, but for simplicity, we'll update it directly
                // Actually, since we're using Supabase auth, we might need to update auth as well
                // For now, just update the username
                showNotification('Password update not implemented in this demo', 'warning');
            }

            const { updateUser } = await import('./auth.js');
            const result = await updateUser(teacher.id, updates);

            if (result.success) {
                showNotification('Teacher updated successfully!', 'success');
                closeModal();
                // Reload the teachers table
                loadTeachersTable();
            } else {
                showNotification(`Update failed: ${result.error}`, 'error');
            }
        } catch (error) {
            showNotification(`Error: ${error.message}`, 'error');
        }
    });
}

async function deleteTeacher(teacherId, teacherUsername) {
    if (!confirm(`Are you sure you want to delete teacher "${teacherUsername}"? This action cannot be undone.`)) {
        return;
    }

    try {
        const { deleteUser } = await import('./auth.js');
        const result = await deleteUser(teacherId);

        if (result.success) {
            showNotification('Teacher deleted successfully!', 'success');
            // Reload the teachers table
            loadTeachersTable();
        } else {
            showNotification(`Delete failed: ${result.error}`, 'error');
        }
    } catch (error) {
        showNotification(`Error: ${error.message}`, 'error');
    }
}

// Helper function to show notifications (fallback if ui.js not loaded)
function showNotification(message, type = 'info') {
    if (typeof window.showNotification === 'function') {
        window.showNotification(message, type);
    } else {
        console.log(`[${type}] ${message}`);
        alert(message);
    }
}
