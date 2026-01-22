import { getDatabase } from '../config/database.js';
import { now } from '../utils/date-helpers.js';

class AgentModel {
  /**
   * Create or update an agent
   */
  upsert(agentData) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO agents (agent_key, name, description, configuration, tools, last_synced_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(agent_key) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        configuration = excluded.configuration,
        tools = excluded.tools,
        last_synced_at = excluded.last_synced_at,
        updated_at = excluded.updated_at
    `);

    const result = stmt.run(
      agentData.agent_key,
      agentData.name || null,
      agentData.description || null,
      JSON.stringify(agentData.configuration || {}),
      JSON.stringify(agentData.tools || []),
      now(),
      now()
    );

    return this.findByKey(agentData.agent_key);
  }

  /**
   * Find agent by key
   */
  findByKey(agentKey) {
    const db = getDatabase();
    const stmt = db.prepare('SELECT * FROM agents WHERE agent_key = ?');
    const agent = stmt.get(agentKey);

    if (agent) {
      agent.configuration = JSON.parse(agent.configuration || '{}');
      agent.tools = JSON.parse(agent.tools || '[]');
    }

    return agent;
  }

  /**
   * Find agent by ID
   */
  findById(id) {
    const db = getDatabase();
    const stmt = db.prepare('SELECT * FROM agents WHERE id = ?');
    const agent = stmt.get(id);

    if (agent) {
      agent.configuration = JSON.parse(agent.configuration || '{}');
      agent.tools = JSON.parse(agent.tools || '[]');
    }

    return agent;
  }

  /**
   * List all agents with pagination
   */
  list(limit = 20, offset = 0) {
    const db = getDatabase();
    const stmt = db.prepare(`
      SELECT a.*,
        (SELECT COUNT(*) FROM sessions WHERE agent_id = a.id) as session_count,
        (SELECT COUNT(*) FROM events e JOIN sessions s ON e.session_id = s.id WHERE s.agent_id = a.id) as event_count
      FROM agents a
      ORDER BY a.updated_at DESC
      LIMIT ? OFFSET ?
    `);

    const agents = stmt.all(limit, offset);

    return agents.map(agent => ({
      ...agent,
      configuration: JSON.parse(agent.configuration || '{}'),
      tools: JSON.parse(agent.tools || '[]')
    }));
  }

  /**
   * Count total agents
   */
  count() {
    const db = getDatabase();
    const stmt = db.prepare('SELECT COUNT(*) as count FROM agents');
    return stmt.get().count;
  }

  /**
   * Get agent statistics
   */
  getStats(agentKey) {
    const db = getDatabase();
    const agent = this.findByKey(agentKey);

    if (!agent) return null;

    const statsStmt = db.prepare(`
      SELECT
        COUNT(DISTINCT s.id) as total_sessions,
        COUNT(e.id) as total_events,
        SUM(CASE WHEN e.error_message IS NOT NULL THEN 1 ELSE 0 END) as error_count,
        SUM(CASE WHEN e.event_type = 'tool_input' THEN 1 ELSE 0 END) as tool_calls
      FROM sessions s
      LEFT JOIN events e ON e.session_id = s.id
      WHERE s.agent_id = ?
    `);

    const stats = statsStmt.get(agent.id);

    return {
      ...agent,
      stats: {
        totalSessions: stats.total_sessions || 0,
        totalEvents: stats.total_events || 0,
        errorCount: stats.error_count || 0,
        toolCalls: stats.tool_calls || 0,
        errorRate: stats.total_events > 0
          ? ((stats.error_count / stats.total_events) * 100).toFixed(2) + '%'
          : '0%'
      }
    };
  }
}

export default new AgentModel();
