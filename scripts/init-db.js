import 'dotenv/config';
import { initializeSchema, closeDatabase } from '../src/config/database.js';
import logger from '../src/utils/logger.js';

logger.info('Initializing database...');

try {
  initializeSchema();
  logger.info('Database initialized successfully');
} catch (error) {
  logger.error('Failed to initialize database', { error: error.message });
  process.exit(1);
} finally {
  closeDatabase();
}
