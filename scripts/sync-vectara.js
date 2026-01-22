import 'dotenv/config';
import { initializeSchema, closeDatabase } from '../src/config/database.js';
import { validateConfig } from '../src/config/vectara.js';
import eventIngestion from '../src/services/event-ingestion.js';
import logger from '../src/utils/logger.js';

async function main() {
  logger.info('Starting Vectara sync...');

  try {
    // Initialize database
    initializeSchema();

    // Validate config
    if (!validateConfig()) {
      throw new Error('Vectara configuration is missing. Set VECTARA_API_KEY and VECTARA_CUSTOMER_ID');
    }

    // Run full sync
    const result = await eventIngestion.fullSync();

    logger.info('Sync completed', result);
  } catch (error) {
    logger.error('Sync failed', { error: error.message });
    process.exit(1);
  } finally {
    closeDatabase();
  }
}

main();
