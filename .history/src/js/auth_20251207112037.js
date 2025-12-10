// Centralized Authentication Module for Student Attendance System

import systemClock from './clock-api.js';
import { supabase } from './supabase-config.js';
import CryptoJS from 'https://cdn.jsdelivr.net/npm/crypto-js@4.1.1/+esm';

// Check if user is logged in
export function isLoggedIn() {
    const loggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const loginTime = localStorage.getItem('loginTime');
    
    // Session timeout (8 hours)
    if (loggedIn && loginTime) {
        const loginDate = new Date(loginTime);
        const now = systemClock.now();
        const hoursDiff = (now - loginDate) / (1000 * 60 * 60);
        
        if (hoursDiff > 8) { // 8 hour session timeout
            localStorage.removeItem('isLoggedIn');
            localStorage.removeItem('loginTime');
            return false;
        }
    }
    
    return loggedIn;
}

// Set login status in localStorage
export function setLoggedIn(status) {
    localStorage.setItem('isLoggedIn', status.toString());
    localStorage.setItem('loginTime', systemClock.timestamp());
}

export function logout() {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('username');
    localStorage.removeItem('loginTime');
    window.location.href = 'login.html';
}

export function confirmLogout(event) {
    event.preventDefault(); // Prevent the default link behavior
    const confirmation = confirm("Are you sure you want to log out?");
    if (confirmation) {
        logout();
      }
    }

export function redirectToLogin() {
    window.location.href = 'login.html';
}

// Validate credentials against fixed values
export function validateCredentials(username, password) {
    return username === 'admin' && password === 'admin123';
}

// Register a new user
export async function registerUser(username, password, role) {
    try {
        // Hash the password
        const passwordHash = CryptoJS.SHA256(password).toString();

        // Insert into users table
        const { data, error } = await supabase
            .from('users')
            .insert([
                {
                    username: username,
                    password_hash: passwordHash,
                    role: role
                }
            ]);

        if (error) {
            console.error('Error registering user:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data };
    } catch (err) {
        console.error('Registration failed:', err);
        return { success: false, error: err.message };
    }
}
    
// Make functions globally available for HTML inline scripts
window.isLoggedIn = isLoggedIn;
window.redirectToLogin = redirectToLogin;
window.logout = logout;
window.confirmLogout = confirmLogout;
window.registerUser = registerUser;
