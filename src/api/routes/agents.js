import { Router } from 'express';
import agentModel from '../../models/agent.js';
import eventIngestion from '../../services/event-ingestion.js';
import logger from '../../utils/logger.js';

const router = Router();

/**
 * GET /api/agents
 * List all agents with pagination
 */
router.get('/', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const offset = parseInt(req.query.offset) || 0;

    const agents = agentModel.list(limit, offset);
    const total = agentModel.count();

    res.json({
      agents,
      total,
      limit,
      offset,
      hasMore: offset + agents.length < total
    });
  } catch (error) {
    logger.error('Failed to list agents', { error: error.message });
    res.status(500).json({ error: 'Failed to list agents' });
  }
});

/**
 * GET /api/agents/:agentKey
 * Get agent details with statistics
 */
router.get('/:agentKey', (req, res) => {
  try {
    const { agentKey } = req.params;
    const agentWithStats = agentModel.getStats(agentKey);

    if (!agentWithStats) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    res.json(agentWithStats);
  } catch (error) {
    logger.error('Failed to get agent', { error: error.message });
    res.status(500).json({ error: 'Failed to get agent details' });
  }
});

/**
 * POST /api/agents/:agentKey/sync
 * Force sync agent from Vectara
 */
router.post('/:agentKey/sync', async (req, res) => {
  try {
    const { agentKey } = req.params;

    await eventIngestion.syncAgent(agentKey);
    await eventIngestion.syncSessions(agentKey);

    const agent = agentModel.getStats(agentKey);

    res.json({
      success: true,
      message: `Agent ${agentKey} synced successfully`,
      agent
    });
  } catch (error) {
    logger.error('Failed to sync agent', { error: error.message });
    res.status(500).json({ error: 'Failed to sync agent' });
  }
});

export default router;
