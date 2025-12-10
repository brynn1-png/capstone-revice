// Grade Scan Configuration API functions
import { supabase } from './supabase-config.js';

// Fetch all grade scan configurations
export async function fetchGradeScanConfig() {
    try {
        const { data, error } = await supabase
            .from('grade_scan_config')
            .select('*')
            .order('grade');

        if (error) {
            console.error('Error fetching grade scan config:', error);
            throw error;
        }

        return data || [];
    } catch (error) {
        console.error('Error in fetchGradeScanConfig:', error);
        throw error;
    }
}

// Add a new grade scan configuration
export async function addGradeScanConfig(config) {
    try {
        const { data, error } = await supabase
            .from('grade_scan_config')
            .insert([config])
            .select();

        if (error) {
            console.error('Error adding grade scan config:', error);
            throw error;
        }

        return data;
    } catch (error) {
        console.error('Error in addGradeScanConfig:', error);
        throw error;
    }
}

// Update an existing grade scan configuration
export async function updateGradeScanConfig(id, config) {
    try {
        const { data, error } = await supabase
            .from('grade_scan_config')
            .update(config)
            .eq('id', id)
            .select();

        if (error) {
            console.error('Error updating grade scan config:', error);
            throw error;
        }

        return data;
    } catch (error) {
        console.error('Error in updateGradeScanConfig:', error);
        throw error;
    }
}

// Delete a grade scan configuration
export async function deleteGradeScanConfig(id) {
    try {
        const { data, error } = await supabase
            .from('grade_scan_config')
            .delete()
            .eq('id', id)
            .select();

        if (error) {
            console.error('Error deleting grade scan config:', error);
            throw error;
        }

        return data;
    } catch (error) {
        console.error('Error in deleteGradeScanConfig:', error);
        throw error;
    }
}
