import { getDatabase } from '../config/database.js';
import { now, calculateDuration } from '../utils/date-helpers.js';

class EventModel {
  /**
   * Create a new event
   */
  create(eventData) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO events (
        event_key, session_id, event_type, sequence_number, timestamp,
        content, tool_name, tool_input, tool_output, duration_ms,
        tokens_used, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      eventData.event_key || null,
      eventData.session_id,
      eventData.event_type,
      eventData.sequence_number || null,
      eventData.timestamp || now(),
      JSON.stringify(eventData.content || {}),
      eventData.tool_name || null,
      eventData.tool_input ? JSON.stringify(eventData.tool_input) : null,
      eventData.tool_output ? JSON.stringify(eventData.tool_output) : null,
      eventData.duration_ms || null,
      eventData.tokens_used || null,
      eventData.error_message || null
    );

    if (result.changes > 0) {
      return this.findById(result.lastInsertRowid);
    }
    return null;
  }

  /**
   * Batch insert events
   */
  batchCreate(events) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO events (
        event_key, session_id, event_type, sequence_number, timestamp,
        content, tool_name, tool_input, tool_output, duration_ms,
        tokens_used, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMany = db.transaction((events) => {
      let inserted = 0;
      for (const event of events) {
        const result = stmt.run(
          event.event_key || null,
          event.session_id,
          event.event_type,
          event.sequence_number || null,
          event.timestamp || now(),
          JSON.stringify(event.content || {}),
          event.tool_name || null,
          event.tool_input ? JSON.stringify(event.tool_input) : null,
          event.tool_output ? JSON.stringify(event.tool_output) : null,
          event.duration_ms || null,
          event.tokens_used || null,
          event.error_message || null
        );
        if (result.changes > 0) inserted++;
      }
      return inserted;
    });

    return insertMany(events);
  }

  /**
   * Find event by ID
   */
  findById(id) {
    const db = getDatabase();
    const stmt = db.prepare('SELECT * FROM events WHERE id = ?');
    const event = stmt.get(id);

    if (event) {
      event.content = JSON.parse(event.content || '{}');
      event.tool_input = event.tool_input ? JSON.parse(event.tool_input) : null;
      event.tool_output = event.tool_output ? JSON.parse(event.tool_output) : null;
    }

    return event;
  }

  /**
   * Find event by key
   */
  findByKey(eventKey) {
    const db = getDatabase();
    const stmt = db.prepare('SELECT * FROM events WHERE event_key = ?');
    const event = stmt.get(eventKey);

    if (event) {
      event.content = JSON.parse(event.content || '{}');
      event.tool_input = event.tool_input ? JSON.parse(event.tool_input) : null;
      event.tool_output = event.tool_output ? JSON.parse(event.tool_output) : null;
    }

    return event;
  }

  /**
   * List events for a session
   */
  listBySession(sessionId, filters = {}) {
    const db = getDatabase();

    let query = 'SELECT * FROM events WHERE session_id = ?';
    const params = [sessionId];

    if (filters.type) {
      query += ' AND event_type = ?';
      params.push(filters.type);
    }

    query += ' ORDER BY sequence_number ASC, timestamp ASC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    const stmt = db.prepare(query);
    const events = stmt.all(...params);

    return events.map(e => ({
      ...e,
      content: JSON.parse(e.content || '{}'),
      tool_input: e.tool_input ? JSON.parse(e.tool_input) : null,
      tool_output: e.tool_output ? JSON.parse(e.tool_output) : null
    }));
  }

  /**
   * Get timeline view of events
   */
  getTimeline(sessionId) {
    const events = this.listBySession(sessionId);

    // Calculate durations for tool calls
    const toolInputTimes = {};

    return events.map((event, index) => {
      const timelineEvent = {
        id: event.id,
        type: event.event_type,
        timestamp: event.timestamp,
        sequence: event.sequence_number || index,
        data: {}
      };

      switch (event.event_type) {
        case 'input_message':
          timelineEvent.data = {
            message: event.content.message || event.content.text || event.content
          };
          break;

        case 'reasoning':
          timelineEvent.data = {
            thought: event.content.thought || event.content.reasoning || event.content
          };
          break;

        case 'tool_input':
          timelineEvent.data = {
            toolName: event.tool_name || event.content.tool_name,
            input: event.tool_input || event.content.input || event.content
          };
          // Track start time for duration calculation
          toolInputTimes[event.tool_name] = event.timestamp;
          break;

        case 'tool_output':
          timelineEvent.data = {
            toolName: event.tool_name || event.content.tool_name,
            output: event.tool_output || event.content.output || event.content,
            duration: event.duration_ms
          };
          // Calculate duration if we have the input time
          if (!event.duration_ms && toolInputTimes[event.tool_name]) {
            timelineEvent.data.duration = calculateDuration(
              toolInputTimes[event.tool_name],
              event.timestamp
            );
          }
          break;

        case 'agent_output':
          timelineEvent.data = {
            response: event.content.response || event.content.message || event.content
          };
          break;

        default:
          timelineEvent.data = event.content;
      }

      if (event.error_message) {
        timelineEvent.error = event.error_message;
      }

      return timelineEvent;
    });
  }

  /**
   * Check if event exists
   */
  exists(eventKey) {
    const db = getDatabase();
    const stmt = db.prepare('SELECT 1 FROM events WHERE event_key = ?');
    return !!stmt.get(eventKey);
  }

  /**
   * Get latest event timestamp for a session
   */
  getLatestTimestamp(sessionId) {
    const db = getDatabase();
    const stmt = db.prepare('SELECT MAX(timestamp) as latest FROM events WHERE session_id = ?');
    const result = stmt.get(sessionId);
    return result?.latest || null;
  }

  /**
   * Count events by type
   */
  countByType(sessionId) {
    const db = getDatabase();
    const stmt = db.prepare(`
      SELECT event_type, COUNT(*) as count
      FROM events
      WHERE session_id = ?
      GROUP BY event_type
    `);

    const counts = {};
    stmt.all(sessionId).forEach(row => {
      counts[row.event_type] = row.count;
    });

    return counts;
  }
}

export default new EventModel();
