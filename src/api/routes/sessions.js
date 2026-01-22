import { Router } from 'express';
import sessionModel from '../../models/session.js';
import eventModel from '../../models/event.js';
import sessionManager from '../../services/session-manager.js';
import eventIngestion from '../../services/event-ingestion.js';
import logger from '../../utils/logger.js';

const router = Router();

/**
 * GET /api/sessions
 * List sessions with filters
 */
router.get('/', (req, res) => {
  try {
    const filters = {
      agent_key: req.query.agent_key,
      status: req.query.status,
      from_date: req.query.from_date,
      to_date: req.query.to_date,
      limit: parseInt(req.query.limit) || 50,
      offset: parseInt(req.query.offset) || 0
    };

    const sessions = sessionModel.list(filters);
    const total = sessionModel.count(filters);

    res.json({
      sessions,
      total,
      limit: filters.limit,
      offset: filters.offset,
      hasMore: filters.offset + sessions.length < total
    });
  } catch (error) {
    logger.error('Failed to list sessions', { error: error.message });
    res.status(500).json({ error: 'Failed to list sessions' });
  }
});

/**
 * GET /api/sessions/:sessionKey
 * Get session details with event summary
 */
router.get('/:sessionKey', (req, res) => {
  try {
    const { sessionKey } = req.params;
    const details = sessionManager.getSessionDetails(sessionKey);

    if (!details) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.json(details);
  } catch (error) {
    logger.error('Failed to get session', { error: error.message });
    res.status(500).json({ error: 'Failed to get session details' });
  }
});

/**
 * GET /api/sessions/:sessionKey/events
 * List all events in a session
 */
router.get('/:sessionKey/events', (req, res) => {
  try {
    const { sessionKey } = req.params;
    const session = sessionModel.findByKey(sessionKey);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const filters = {
      type: req.query.type,
      limit: parseInt(req.query.limit) || 100
    };

    const events = eventModel.listBySession(session.id, filters);

    res.json({
      sessionKey,
      events,
      total: events.length
    });
  } catch (error) {
    logger.error('Failed to list events', { error: error.message });
    res.status(500).json({ error: 'Failed to list events' });
  }
});

/**
 * GET /api/sessions/:sessionKey/timeline
 * Get events formatted for timeline visualization
 */
router.get('/:sessionKey/timeline', (req, res) => {
  try {
    const { sessionKey } = req.params;
    const timeline = sessionManager.getSessionTimeline(sessionKey);

    if (!timeline) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.json(timeline);
  } catch (error) {
    logger.error('Failed to get timeline', { error: error.message });
    res.status(500).json({ error: 'Failed to get session timeline' });
  }
});

/**
 * POST /api/sessions/:sessionKey/sync
 * Sync events for a specific session
 */
router.post('/:sessionKey/sync', async (req, res) => {
  try {
    const { sessionKey } = req.params;
    const session = sessionModel.findByKey(sessionKey);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const inserted = await eventIngestion.syncSessionEvents(
      session.agent_key,
      sessionKey
    );

    const details = sessionManager.getSessionDetails(sessionKey);

    res.json({
      success: true,
      message: `Synced ${inserted} new events`,
      session: details
    });
  } catch (error) {
    logger.error('Failed to sync session', { error: error.message });
    res.status(500).json({ error: 'Failed to sync session events' });
  }
});

/**
 * GET /api/sessions/:sessionKey/analyze
 * Analyze session for issues
 */
router.get('/:sessionKey/analyze', (req, res) => {
  try {
    const { sessionKey } = req.params;
    const analysis = sessionManager.analyzeSession(sessionKey);

    if (!analysis) {
      return res.status(404).json({ error: 'Session not found' });
    }

    res.json(analysis);
  } catch (error) {
    logger.error('Failed to analyze session', { error: error.message });
    res.status(500).json({ error: 'Failed to analyze session' });
  }
});

export default router;
