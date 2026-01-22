/**
 * Format a date to ISO string for database storage
 * @param {Date|string} date
 * @returns {string}
 */
export function toISOString(date) {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString();
}

/**
 * Calculate duration in milliseconds between two timestamps
 * @param {string} start - ISO timestamp
 * @param {string} end - ISO timestamp
 * @returns {number|null}
 */
export function calculateDuration(start, end) {
  if (!start || !end) return null;
  const startDate = new Date(start);
  const endDate = new Date(end);
  return endDate.getTime() - startDate.getTime();
}

/**
 * Format duration in milliseconds to human readable string
 * @param {number} ms
 * @returns {string}
 */
export function formatDuration(ms) {
  if (!ms) return 'N/A';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

/**
 * Get current timestamp in ISO format
 * @returns {string}
 */
export function now() {
  return new Date().toISOString();
}

export default { toISOString, calculateDuration, formatDuration, now };
