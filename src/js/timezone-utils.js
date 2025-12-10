/**
 * Timezone Utilities for Philippines (UTC +8 / Asia/Manila)
 * This module provides consistent timezone handling across the application
 */

const PHILIPPINES_TIMEZONE = 'Asia/Manila';
const PHILIPPINES_UTCOFFSET = 8; // UTC +8

/**
 * Convert UTC timestamp to Philippines timezone string
 * @param {Date|string} utcDate - UTC timestamp
 * @returns {string} Formatted datetime string in Philippines timezone (YYYY-MM-DD HH:mm:ss)
 */
export function convertToPhilippineTime(utcDate) {
  try {
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: PHILIPPINES_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(new Date(utcDate));
  } catch (err) {
    console.warn('Error converting to Philippine time:', err);
    return new Date(utcDate).toString();
  }
}

/**
 * Get a Date object adjusted to Philippines timezone (UTC +8)
 * @param {Date|string} utcDate - UTC timestamp
 * @returns {Date} Date object adjusted by +8 hours
 */
export function getPhilippineDate(utcDate) {
  try {
    const utcTime = new Date(utcDate);
    return new Date(utcTime.getTime() + (PHILIPPINES_UTCOFFSET * 60 * 60 * 1000));
  } catch (err) {
    console.warn('Error getting Philippine date:', err);
    return new Date(utcDate);
  }
}

/**
 * Get Philippines date in YYYY-MM-DD format
 * @param {Date|string} utcDate - UTC timestamp
 * @returns {string} Date string in format YYYY-MM-DD
 */
export function getPhilippineDateString(utcDate) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: PHILIPPINES_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date(utcDate));
  } catch (err) {
    console.warn('Error getting Philippine date string:', err);
    return new Date(utcDate).toISOString().split('T')[0];
  }
}

/**
 * Get Philippines time in HH:mm:ss format
 * @param {Date|string} utcDate - UTC timestamp
 * @returns {string} Time string in format HH:mm:ss
 */
export function getPhilippineTimeString(utcDate) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: PHILIPPINES_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(new Date(utcDate));
  } catch (err) {
    console.warn('Error getting Philippine time string:', err);
    return new Date(utcDate).toTimeString().split(' ')[0];
  }
}

/**
 * Format a UTC timestamp to Philippines timezone with custom format
 * @param {Date|string} utcDate - UTC timestamp
 * @param {string} format - Format string (e.g., 'YYYY-MM-DD HH:mm:ss')
 * @returns {string} Formatted datetime
 */
export function formatPhilippineDateTime(utcDate, format = 'YYYY-MM-DD HH:mm:ss') {
  const ph = getPhilippineDate(utcDate);
  const year = ph.getUTCFullYear();
  const month = String(ph.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ph.getUTCDate()).padStart(2, '0');
  const hours = String(ph.getUTCHours()).padStart(2, '0');
  const minutes = String(ph.getUTCMinutes()).padStart(2, '0');
  const seconds = String(ph.getUTCSeconds()).padStart(2, '0');
  
  return format
    .replace('YYYY', year)
    .replace('MM', month)
    .replace('DD', day)
    .replace('HH', hours)
    .replace('mm', minutes)
    .replace('ss', seconds);
}

/**
 * Get current time in Philippines timezone
 * @returns {string} Current time string formatted as HH:mm:ss
 */
export function getCurrentPhilippineTime() {
  return getPhilippineTimeString(new Date());
}

/**
 * Get today's date in Philippines timezone
 * @returns {string} Today's date string in format YYYY-MM-DD
 */
export function getTodayPhilippineDate() {
  return getPhilippineDateString(new Date());
}

/**
 * Check if a UTC timestamp is from today (Philippines timezone)
 * @param {Date|string} utcDate - UTC timestamp
 * @returns {boolean} True if timestamp is from today
 */
export function isToday(utcDate) {
  const todayPH = getTodayPhilippineDate();
  const datePH = getPhilippineDateString(utcDate);
  return todayPH === datePH;
}

/**
 * Check if a UTC timestamp is from a specific date (Philippines timezone)
 * @param {Date|string} utcDate - UTC timestamp
 * @param {string} dateStr - Date string in format YYYY-MM-DD
 * @returns {boolean} True if timestamp is from specified date
 */
export function isDate(utcDate, dateStr) {
  const datePH = getPhilippineDateString(utcDate);
  return datePH === dateStr;
}

export default {
  PHILIPPINES_TIMEZONE,
  PHILIPPINES_UTCOFFSET,
  convertToPhilippineTime,
  getPhilippineDate,
  getPhilippineDateString,
  getPhilippineTimeString,
  formatPhilippineDateTime,
  getCurrentPhilippineTime,
  getTodayPhilippineDate,
  isToday,
  isDate
};

// Attach to window for non-module consumers as well
if (typeof window !== 'undefined') {
  window.timezoneUtils = {
    PHILIPPINES_TIMEZONE,
    PHILIPPINES_UTCOFFSET,
    convertToPhilippineTime,
    getPhilippineDate,
    getPhilippineDateString,
    getPhilippineTimeString,
    formatPhilippineDateTime,
    getCurrentPhilippineTime,
    getTodayPhilippineDate,
    isToday,
    isDate
  };
}
