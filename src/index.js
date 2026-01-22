import 'dotenv/config';
import express from 'express';
import cors from 'cors';

import { initializeSchema, closeDatabase } from './config/database.js';
import { validateConfig } from './config/vectara.js';
import logger from './utils/logger.js';

import agentRoutes from './api/routes/agents.js';
import sessionRoutes from './api/routes/sessions.js';
import analysisRoutes from './api/routes/analysis.js';
import { errorHandler, notFoundHandler } from './api/middleware/error-handler.js';

import eventIngestion from './services/event-ingestion.js';
import vectaraClient from './services/vectara-client.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Request logging
app.use((req, res, next) => {
  logger.debug(`${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', async (req, res) => {
  const vectaraStatus = await vectaraClient.healthCheck();

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    vectara: vectaraStatus
  });
});

// API Routes
app.use('/api/agents', agentRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/analysis', analysisRoutes);

// Sync endpoints
app.post('/api/sync', async (req, res) => {
  try {
    const result = await eventIngestion.fullSync();
    res.json({ success: true, ...result });
  } catch (error) {
    logger.error('Sync failed', { error: error.message });
    res.status(500).json({ error: 'Sync failed', message: error.message });
  }
});

app.post('/api/sync/incremental', async (req, res) => {
  try {
    await eventIngestion.incrementalSync();
    res.json({ success: true, message: 'Incremental sync complete' });
  } catch (error) {
    logger.error('Incremental sync failed', { error: error.message });
    res.status(500).json({ error: 'Sync failed', message: error.message });
  }
});

// Polling control
app.post('/api/polling/start', (req, res) => {
  eventIngestion.startPolling();
  res.json({ success: true, message: 'Polling started' });
});

app.post('/api/polling/stop', (req, res) => {
  eventIngestion.stopPolling();
  res.json({ success: true, message: 'Polling stopped' });
});

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown
function shutdown() {
  logger.info('Shutting down...');
  eventIngestion.stopPolling();
  closeDatabase();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
async function start() {
  try {
    // Initialize database
    initializeSchema();

    // Validate Vectara config
    const vectaraConfigValid = validateConfig();

    // Start server
    app.listen(PORT, () => {
      logger.info(`Server running on http://localhost:${PORT}`);
      logger.info('API endpoints:');
      logger.info('  GET  /health                - Health check');
      logger.info('  GET  /api/agents            - List agents');
      logger.info('  GET  /api/agents/:key       - Agent details');
      logger.info('  POST /api/agents/:key/sync  - Sync agent');
      logger.info('  GET  /api/sessions          - List sessions');
      logger.info('  GET  /api/sessions/:key     - Session details');
      logger.info('  GET  /api/sessions/:key/events   - Session events');
      logger.info('  GET  /api/sessions/:key/timeline - Session timeline');
      logger.info('  GET  /api/sessions/:key/analyze  - Analyze session');
      logger.info('  GET  /api/analysis          - List analyses');
      logger.info('  POST /api/analysis/run      - Run analysis');
      logger.info('  POST /api/sync              - Full sync from Vectara');
      logger.info('  POST /api/sync/incremental  - Incremental sync');
      logger.info('  POST /api/polling/start     - Start event polling');
      logger.info('  POST /api/polling/stop      - Stop event polling');

      if (!vectaraConfigValid) {
        logger.warn('Vectara API not configured. Set VECTARA_API_KEY and VECTARA_CUSTOMER_ID to enable sync.');
      }
    });
  } catch (error) {
    logger.error('Failed to start server', { error: error.message });
    process.exit(1);
  }
}

start();
