import sessionModel from '../models/session.js';
import eventModel from '../models/event.js';
import logger from '../utils/logger.js';
import { formatDuration } from '../utils/date-helpers.js';

class SessionManager {
  /**
   * Get session with full details and statistics
   */
  getSessionDetails(sessionKey) {
    const summary = sessionModel.getEventSummary(sessionKey);

    if (!summary) {
      return null;
    }

    const { session, eventSummary } = summary;

    // Calculate duration
    let duration = null;
    if (session.started_at && session.ended_at) {
      duration = new Date(session.ended_at) - new Date(session.started_at);
    }

    return {
      ...session,
      eventSummary,
      duration,
      durationFormatted: formatDuration(duration)
    };
  }

  /**
   * Get session timeline with enriched events
   */
  getSessionTimeline(sessionKey) {
    const session = sessionModel.findByKey(sessionKey);

    if (!session) {
      return null;
    }

    const timeline = eventModel.getTimeline(session.id);

    return {
      session: {
        key: session.session_key,
        agentKey: session.agent_key,
        agentName: session.agent_name,
        startedAt: session.started_at,
        status: session.status
      },
      timeline
    };
  }

  /**
   * Analyze session for issues
   */
  analyzeSession(sessionKey) {
    const session = sessionModel.findByKey(sessionKey);

    if (!session) {
      return null;
    }

    const events = eventModel.listBySession(session.id);
    const findings = [];

    // Check for repeated tool calls
    const toolCallCounts = {};
    events
      .filter(e => e.event_type === 'tool_input')
      .forEach(e => {
        const key = `${e.tool_name}:${JSON.stringify(e.tool_input)}`;
        toolCallCounts[key] = (toolCallCounts[key] || 0) + 1;
      });

    Object.entries(toolCallCounts)
      .filter(([_, count]) => count > 2)
      .forEach(([key, count]) => {
        const [toolName] = key.split(':');
        findings.push({
          type: 'repeated_tool_call',
          severity: 'warning',
          message: `Tool '${toolName}' called ${count} times with identical parameters`,
          category: 'tool_usage'
        });
      });

    // Check for errors
    const errors = events.filter(e => e.error_message);
    if (errors.length > 0) {
      findings.push({
        type: 'errors_detected',
        severity: errors.length > 3 ? 'critical' : 'warning',
        message: `${errors.length} error(s) detected in session`,
        category: 'error_handling',
        details: errors.map(e => ({
          eventType: e.event_type,
          error: e.error_message
        }))
      });
    }

    // Check for slow tool responses
    const slowTools = events
      .filter(e => e.event_type === 'tool_output' && e.duration_ms > 5000)
      .map(e => ({
        toolName: e.tool_name,
        duration: e.duration_ms
      }));

    if (slowTools.length > 0) {
      findings.push({
        type: 'slow_tool_responses',
        severity: 'info',
        message: `${slowTools.length} tool response(s) took longer than 5 seconds`,
        category: 'performance',
        details: slowTools
      });
    }

    // Check for multiple reasoning steps before action
    let consecutiveReasoning = 0;
    let maxConsecutiveReasoning = 0;

    events.forEach(e => {
      if (e.event_type === 'reasoning') {
        consecutiveReasoning++;
        maxConsecutiveReasoning = Math.max(maxConsecutiveReasoning, consecutiveReasoning);
      } else {
        consecutiveReasoning = 0;
      }
    });

    if (maxConsecutiveReasoning > 3) {
      findings.push({
        type: 'excessive_reasoning',
        severity: 'info',
        message: `Agent had ${maxConsecutiveReasoning} consecutive reasoning steps, may indicate unclear instructions`,
        category: 'instruction_quality'
      });
    }

    return {
      sessionKey,
      totalEvents: events.length,
      findings,
      overallSeverity: this.calculateOverallSeverity(findings)
    };
  }

  /**
   * Calculate overall severity from findings
   */
  calculateOverallSeverity(findings) {
    if (findings.some(f => f.severity === 'critical')) return 'critical';
    if (findings.some(f => f.severity === 'warning')) return 'warning';
    if (findings.length > 0) return 'info';
    return 'healthy';
  }

  /**
   * Get recent sessions across all agents
   */
  getRecentSessions(limit = 10) {
    return sessionModel.list({ limit });
  }

  /**
   * Mark session as completed
   */
  completeSession(sessionKey) {
    const session = sessionModel.findByKey(sessionKey);

    if (!session) {
      return null;
    }

    // Update stats and mark completed
    sessionModel.updateStats(session.id);

    const db = require('../config/database.js').getDatabase();
    db.prepare('UPDATE sessions SET status = ? WHERE id = ?')
      .run('completed', session.id);

    return sessionModel.findByKey(sessionKey);
  }
}

export default new SessionManager();
