import { getDatabase } from '../config/database.js';
import { now } from '../utils/date-helpers.js';

class SessionModel {
  /**
   * Create or update a session
   */
  upsert(sessionData) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO sessions (session_key, agent_id, started_at, ended_at, status, total_events, total_tool_calls, total_tokens_used, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_key) DO UPDATE SET
        ended_at = excluded.ended_at,
        status = excluded.status,
        total_events = excluded.total_events,
        total_tool_calls = excluded.total_tool_calls,
        total_tokens_used = excluded.total_tokens_used,
        metadata = excluded.metadata
    `);

    stmt.run(
      sessionData.session_key,
      sessionData.agent_id,
      sessionData.started_at || null,
      sessionData.ended_at || null,
      sessionData.status || 'active',
      sessionData.total_events || 0,
      sessionData.total_tool_calls || 0,
      sessionData.total_tokens_used || null,
      JSON.stringify(sessionData.metadata || {})
    );

    return this.findByKey(sessionData.session_key);
  }

  /**
   * Find session by key
   */
  findByKey(sessionKey) {
    const db = getDatabase();
    const stmt = db.prepare(`
      SELECT s.*, a.agent_key, a.name as agent_name
      FROM sessions s
      JOIN agents a ON a.id = s.agent_id
      WHERE s.session_key = ?
    `);
    const session = stmt.get(sessionKey);

    if (session) {
      session.metadata = JSON.parse(session.metadata || '{}');
    }

    return session;
  }

  /**
   * Find session by ID
   */
  findById(id) {
    const db = getDatabase();
    const stmt = db.prepare(`
      SELECT s.*, a.agent_key, a.name as agent_name
      FROM sessions s
      JOIN agents a ON a.id = s.agent_id
      WHERE s.id = ?
    `);
    const session = stmt.get(id);

    if (session) {
      session.metadata = JSON.parse(session.metadata || '{}');
    }

    return session;
  }

  /**
   * List sessions with filters
   */
  list(filters = {}) {
    const db = getDatabase();

    let query = `
      SELECT s.*, a.agent_key, a.name as agent_name
      FROM sessions s
      JOIN agents a ON a.id = s.agent_id
      WHERE 1=1
    `;
    const params = [];

    if (filters.agent_key) {
      query += ' AND a.agent_key = ?';
      params.push(filters.agent_key);
    }

    if (filters.status) {
      query += ' AND s.status = ?';
      params.push(filters.status);
    }

    if (filters.from_date) {
      query += ' AND s.started_at >= ?';
      params.push(filters.from_date);
    }

    if (filters.to_date) {
      query += ' AND s.started_at <= ?';
      params.push(filters.to_date);
    }

    query += ' ORDER BY s.started_at DESC';
    query += ` LIMIT ? OFFSET ?`;
    params.push(filters.limit || 50);
    params.push(filters.offset || 0);

    const stmt = db.prepare(query);
    const sessions = stmt.all(...params);

    return sessions.map(s => ({
      ...s,
      metadata: JSON.parse(s.metadata || '{}')
    }));
  }

  /**
   * Count sessions with filters
   */
  count(filters = {}) {
    const db = getDatabase();

    let query = `
      SELECT COUNT(*) as count
      FROM sessions s
      JOIN agents a ON a.id = s.agent_id
      WHERE 1=1
    `;
    const params = [];

    if (filters.agent_key) {
      query += ' AND a.agent_key = ?';
      params.push(filters.agent_key);
    }

    if (filters.status) {
      query += ' AND s.status = ?';
      params.push(filters.status);
    }

    const stmt = db.prepare(query);
    return stmt.get(...params).count;
  }

  /**
   * Update session statistics
   */
  updateStats(sessionId) {
    const db = getDatabase();

    const statsStmt = db.prepare(`
      SELECT
        COUNT(*) as total_events,
        SUM(CASE WHEN event_type = 'tool_input' THEN 1 ELSE 0 END) as total_tool_calls,
        SUM(tokens_used) as total_tokens_used,
        MIN(timestamp) as started_at,
        MAX(timestamp) as ended_at
      FROM events
      WHERE session_id = ?
    `);

    const stats = statsStmt.get(sessionId);

    const updateStmt = db.prepare(`
      UPDATE sessions
      SET total_events = ?, total_tool_calls = ?, total_tokens_used = ?,
          started_at = COALESCE(started_at, ?), ended_at = ?
      WHERE id = ?
    `);

    updateStmt.run(
      stats.total_events || 0,
      stats.total_tool_calls || 0,
      stats.total_tokens_used || null,
      stats.started_at,
      stats.ended_at,
      sessionId
    );

    return this.findById(sessionId);
  }

  /**
   * Get event summary for a session
   */
  getEventSummary(sessionKey) {
    const db = getDatabase();
    const session = this.findByKey(sessionKey);

    if (!session) return null;

    const summaryStmt = db.prepare(`
      SELECT
        event_type,
        COUNT(*) as count
      FROM events
      WHERE session_id = ?
      GROUP BY event_type
    `);

    const byType = {};
    summaryStmt.all(session.id).forEach(row => {
      byType[row.event_type] = row.count;
    });

    return {
      session,
      eventSummary: {
        total: session.total_events,
        byType
      }
    };
  }
}

export default new SessionModel();
