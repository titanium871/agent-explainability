import vectaraClient from './vectara-client.js';
import agentModel from '../models/agent.js';
import sessionModel from '../models/session.js';
import eventModel from '../models/event.js';
import vectaraConfig from '../config/vectara.js';
import logger from '../utils/logger.js';

class EventIngestionService {
  constructor() {
    this.isRunning = false;
    this.pollInterval = null;
  }

  /**
   * Sync all agents from Vectara
   */
  async syncAgents() {
    logger.info('Starting agent sync...');
    let pageKey = null;
    let totalSynced = 0;

    try {
      do {
        const response = await vectaraClient.listAgents(50, pageKey);

        if (response.agents) {
          for (const agent of response.agents) {
            await this.syncAgent(agent.key);
            totalSynced++;
          }
        }

        pageKey = response.metadata?.page_key;
      } while (pageKey);

      logger.info(`Agent sync complete. Synced ${totalSynced} agents.`);
      return totalSynced;
    } catch (error) {
      logger.error('Agent sync failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Sync a single agent and its details
   */
  async syncAgent(agentKey) {
    try {
      const agentDetails = await vectaraClient.getAgent(agentKey);

      agentModel.upsert({
        agent_key: agentKey,
        name: agentDetails.name,
        description: agentDetails.description,
        configuration: agentDetails,
        tools: agentDetails.tool_configurations || []
      });

      logger.debug(`Synced agent: ${agentKey}`);
      return agentDetails;
    } catch (error) {
      logger.error(`Failed to sync agent ${agentKey}`, { error: error.message });
      throw error;
    }
  }

  /**
   * Sync sessions for an agent
   */
  async syncSessions(agentKey) {
    const agent = agentModel.findByKey(agentKey);
    if (!agent) {
      throw new Error(`Agent not found: ${agentKey}`);
    }

    logger.info(`Syncing sessions for agent: ${agentKey}`);
    let pageKey = null;
    let totalSynced = 0;

    try {
      do {
        const response = await vectaraClient.listSessions(agentKey, 50, pageKey);

        if (response.sessions) {
          for (const session of response.sessions) {
            sessionModel.upsert({
              session_key: session.key,
              agent_id: agent.id,
              started_at: session.created_at,
              status: session.status || 'active',
              metadata: session
            });
            totalSynced++;
          }
        }

        pageKey = response.metadata?.page_key;
      } while (pageKey);

      logger.info(`Session sync complete for ${agentKey}. Synced ${totalSynced} sessions.`);
      return totalSynced;
    } catch (error) {
      logger.error(`Session sync failed for agent ${agentKey}`, { error: error.message });
      throw error;
    }
  }

  /**
   * Sync events for a session
   */
  async syncSessionEvents(agentKey, sessionKey) {
    const session = sessionModel.findByKey(sessionKey);
    if (!session) {
      throw new Error(`Session not found: ${sessionKey}`);
    }

    logger.info(`Syncing events for session: ${sessionKey}`);

    try {
      const events = await vectaraClient.getAllEvents(agentKey, sessionKey);

      const normalizedEvents = events.map((event, index) =>
        this.normalizeEvent(event, session.id, index)
      );

      const inserted = eventModel.batchCreate(normalizedEvents);

      // Update session statistics
      sessionModel.updateStats(session.id);

      logger.info(`Event sync complete for ${sessionKey}. Inserted ${inserted} new events.`);
      return inserted;
    } catch (error) {
      logger.error(`Event sync failed for session ${sessionKey}`, { error: error.message });
      throw error;
    }
  }

  /**
   * Normalize a Vectara event to our schema
   */
  normalizeEvent(vectaraEvent, sessionId, sequenceNumber) {
    const event = {
      event_key: vectaraEvent.key || vectaraEvent.id,
      session_id: sessionId,
      event_type: this.mapEventType(vectaraEvent.type),
      sequence_number: sequenceNumber,
      timestamp: vectaraEvent.timestamp || vectaraEvent.created_at,
      content: vectaraEvent,
      tokens_used: vectaraEvent.usage?.tokens || null,
      error_message: vectaraEvent.error?.message || null
    };

    // Extract tool-specific data
    if (event.event_type === 'tool_input') {
      event.tool_name = vectaraEvent.tool_name || vectaraEvent.content?.tool_name;
      event.tool_input = vectaraEvent.input || vectaraEvent.content?.input;
    } else if (event.event_type === 'tool_output') {
      event.tool_name = vectaraEvent.tool_name || vectaraEvent.content?.tool_name;
      event.tool_output = vectaraEvent.output || vectaraEvent.content?.output;
      event.duration_ms = vectaraEvent.duration_ms || vectaraEvent.content?.duration_ms;
    }

    return event;
  }

  /**
   * Map Vectara event types to our types
   */
  mapEventType(vectaraType) {
    const typeMap = {
      'user_input': 'input_message',
      'user_message': 'input_message',
      'input': 'input_message',
      'tool_call': 'tool_input',
      'tool_invocation': 'tool_input',
      'tool_result': 'tool_output',
      'tool_response': 'tool_output',
      'assistant_output': 'agent_output',
      'assistant_message': 'agent_output',
      'output': 'agent_output',
      'thought': 'reasoning',
      'chain_of_thought': 'reasoning'
    };

    return typeMap[vectaraType] || vectaraType;
  }

  /**
   * Full sync - all agents, sessions, and events
   */
  async fullSync() {
    logger.info('Starting full sync...');
    const startTime = Date.now();

    try {
      // Sync agents
      await this.syncAgents();

      // Get all agents and sync their sessions and events
      const agents = agentModel.list(100);

      for (const agent of agents) {
        await this.syncSessions(agent.agent_key);

        // Get sessions and sync events
        const sessions = sessionModel.list({ agent_key: agent.agent_key, limit: 100 });

        for (const session of sessions) {
          await this.syncSessionEvents(agent.agent_key, session.session_key);
        }
      }

      const duration = Date.now() - startTime;
      logger.info(`Full sync complete in ${duration}ms`);

      return { success: true, duration };
    } catch (error) {
      logger.error('Full sync failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Incremental sync - only new sessions and events
   */
  async incrementalSync() {
    logger.info('Starting incremental sync...');

    try {
      const agents = agentModel.list(100);

      for (const agent of agents) {
        // Sync new sessions
        await this.syncSessions(agent.agent_key);

        // Sync events for active sessions
        const activeSessions = sessionModel.list({
          agent_key: agent.agent_key,
          status: 'active',
          limit: 50
        });

        for (const session of activeSessions) {
          await this.syncSessionEvents(agent.agent_key, session.session_key);
        }
      }

      logger.info('Incremental sync complete');
    } catch (error) {
      logger.error('Incremental sync failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Start polling for new events
   */
  startPolling() {
    if (this.isRunning) {
      logger.warn('Polling is already running');
      return;
    }

    this.isRunning = true;
    const interval = vectaraConfig.pollIntervalMs;

    logger.info(`Starting event polling (interval: ${interval}ms)`);

    this.pollInterval = setInterval(async () => {
      try {
        await this.incrementalSync();
      } catch (error) {
        logger.error('Polling sync error', { error: error.message });
      }
    }, interval);
  }

  /**
   * Stop polling
   */
  stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.isRunning = false;
    logger.info('Event polling stopped');
  }
}

export default new EventIngestionService();
