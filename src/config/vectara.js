import logger from '../utils/logger.js';

const config = {
  apiUrl: process.env.VECTARA_API_URL || 'https://api.vectara.io/v2',
  apiKey: process.env.VECTARA_API_KEY,
  customerId: process.env.VECTARA_CUSTOMER_ID,
  pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS) || 30000,
  maxEventsPerPoll: parseInt(process.env.MAX_EVENTS_PER_POLL) || 100,
};

export function validateConfig() {
  const missing = [];

  if (!config.apiKey) missing.push('VECTARA_API_KEY');
  if (!config.customerId) missing.push('VECTARA_CUSTOMER_ID');

  if (missing.length > 0) {
    logger.warn(`Missing Vectara configuration: ${missing.join(', ')}`);
    logger.warn('Some features will be unavailable until configuration is provided');
    return false;
  }

  logger.info('Vectara configuration validated');
  return true;
}

export default config;
