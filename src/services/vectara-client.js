import fetch from 'node-fetch';
import vectaraConfig from '../config/vectara.js';
import logger from '../utils/logger.js';

class VectaraClient {
  constructor() {
    this.baseUrl = vectaraConfig.apiUrl;
    this.apiKey = vectaraConfig.apiKey;
    this.customerId = vectaraConfig.customerId;
  }

  /**
   * Make authenticated request to Vectara API
   */
  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;

    const headers = {
      'Content-Type': 'application/json',
      'x-api-key': this.apiKey,
      'customer-id': this.customerId,
      ...options.headers
    };

    try {
      const response = await fetch(url, {
        ...options,
        headers
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Vectara API error: ${response.status} - ${errorBody}`);
      }

      return await response.json();
    } catch (error) {
      logger.error(`Vectara API request failed: ${endpoint}`, { error: error.message });
      throw error;
    }
  }

  /**
   * List all agents with optional pagination
   */
  async listAgents(limit = 20, pageKey = null) {
    let endpoint = `/agents?limit=${limit}`;
    if (pageKey) {
      endpoint += `&page_key=${pageKey}`;
    }

    const response = await this.request(endpoint);
    logger.debug(`Listed ${response.agents?.length || 0} agents`);
    return response;
  }

  /**
   * Get agent details by key
   */
  async getAgent(agentKey) {
    const response = await this.request(`/agents/${agentKey}`);
    logger.debug(`Fetched agent: ${agentKey}`);
    return response;
  }

  /**
   * List all sessions for an agent
   */
  async listSessions(agentKey, limit = 50, pageKey = null) {
    let endpoint = `/agents/${agentKey}/sessions?limit=${limit}`;
    if (pageKey) {
      endpoint += `&page_key=${pageKey}`;
    }

    const response = await this.request(endpoint);
    logger.debug(`Listed ${response.sessions?.length || 0} sessions for agent ${agentKey}`);
    return response;
  }

  /**
   * Get session details
   */
  async getSession(agentKey, sessionKey) {
    const response = await this.request(`/agents/${agentKey}/sessions/${sessionKey}`);
    logger.debug(`Fetched session: ${sessionKey}`);
    return response;
  }

  /**
   * List all events in a session with pagination
   */
  async listEvents(agentKey, sessionKey, limit = 100, pageKey = null) {
    let endpoint = `/agents/${agentKey}/sessions/${sessionKey}/events?limit=${limit}`;
    if (pageKey) {
      endpoint += `&page_key=${pageKey}`;
    }

    const response = await this.request(endpoint);
    logger.debug(`Listed ${response.events?.length || 0} events for session ${sessionKey}`);
    return response;
  }

  /**
   * Get specific event details
   */
  async getEvent(agentKey, sessionKey, eventKey) {
    const response = await this.request(`/agents/${agentKey}/sessions/${sessionKey}/events/${eventKey}`);
    return response;
  }

  /**
   * List available tools
   */
  async listTools(limit = 50, pageKey = null) {
    let endpoint = `/tools?limit=${limit}`;
    if (pageKey) {
      endpoint += `&page_key=${pageKey}`;
    }

    const response = await this.request(endpoint);
    logger.debug(`Listed ${response.tools?.length || 0} tools`);
    return response;
  }

  /**
   * Get tool details
   */
  async getTool(toolKey) {
    const response = await this.request(`/tools/${toolKey}`);
    return response;
  }

  /**
   * Fetch all pages of events for a session
   */
  async getAllEvents(agentKey, sessionKey) {
    const allEvents = [];
    let pageKey = null;
    let hasMore = true;

    while (hasMore) {
      const response = await this.listEvents(agentKey, sessionKey, 100, pageKey);

      if (response.events && response.events.length > 0) {
        allEvents.push(...response.events);
      }

      pageKey = response.metadata?.page_key;
      hasMore = !!pageKey;
    }

    logger.info(`Fetched all ${allEvents.length} events for session ${sessionKey}`);
    return allEvents;
  }

  /**
   * Check API connectivity
   */
  async healthCheck() {
    try {
      await this.listAgents(1);
      return { status: 'connected', message: 'Vectara API is accessible' };
    } catch (error) {
      return { status: 'error', message: error.message };
    }
  }
}

export default new VectaraClient();
