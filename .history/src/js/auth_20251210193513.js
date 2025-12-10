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
export function setLoggedIn(user) {
    if (user) {
        localStorage.setItem('isLoggedIn', 'true');
        localStorage.setItem('loginTime', systemClock.timestamp());
        localStorage.setItem('username', user.username);
        localStorage.setItem('userRole', user.role);
    } else {
        localStorage.setItem('isLoggedIn', 'false');
        localStorage.removeItem('loginTime');
        localStorage.removeItem('username');
        localStorage.removeItem('userRole');
    }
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

// Validate credentials against Supabase users table
export async function validateCredentials(username, password) {
    try {
        // Query the users table for the username
        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('username', username)
            .single();

        if (error || !user) {
            console.error('User not found or error:', error);
            return null;
        }

        // Verify password hash
        const hashedPassword = CryptoJS.SHA256(password).toString();
        if (hashedPassword === user.password_hash) {
            return user; // Return user object if valid
        } else {
            return null; // Invalid password
        }
    } catch (err) {
        console.error('Error validating credentials:', err);
        return null;
    }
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

// Get current user role from localStorage
export function getCurrentUserRole() {
    return localStorage.getItem('userRole');
}

// Fetch users by role
export async function fetchUsersByRole(role) {
    try {
        const { data: users, error } = await supabase
            .from('users')
            .select('id, username, role, created_at')
            .eq('role', role);

        if (error) {
            console.error('Error fetching users:', error);
            return [];
        }

        return users || [];
    } catch (err) {
        console.error('Error fetching users:', err);
        return [];
    }
}

// Update user details
export async function updateUser(userId, updates) {
    try {
        const { data, error } = await supabase
            .from('users')
            .update(updates)
            .eq('id', userId);

        if (error) {
            console.error('Error updating user:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data };
    } catch (err) {
        console.error('Update failed:', err);
        return { success: false, error: err.message };
    }
}

// Delete user
export async function deleteUser(userId) {
    try {
        const { data, error } = await supabase
            .from('users')
            .delete()
            .eq('id', userId);

        if (error) {
            console.error('Error deleting user:', error);
            return { success: false, error: error.message };
        }

        return { success: true, data: data };
    } catch (err) {
        console.error('Delete failed:', err);
        return { success: false, error: err.message };
    }
}

// Check if current user has specific role
export function hasRole(role) {
    const currentRole = getCurrentUserRole();
    return currentRole === role;
}

// Check if current user has permission
export function hasPermission(permission) {
    const role = getCurrentUserRole();
    if (!role) return false;

    // Define permissions by role
    const permissions = {
        admin: ['read', 'write', 'delete', 'manage_users', 'manage_settings'],
        teacher: ['read', 'write']
    };

    return permissions[role]?.includes(permission) || false;
}

// Make functions globally available for HTML inline scripts
window.isLoggedIn = isLoggedIn;
window.redirectToLogin = redirectToLogin;
window.logout = logout;
window.confirmLogout = confirmLogout;
window.registerUser = registerUser;
window.getCurrentUserRole = getCurrentUserRole;
window.hasRole = hasRole;
window.hasPermission = hasPermission;
