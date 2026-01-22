import { getDatabase } from '../config/database.js';
import { now } from '../utils/date-helpers.js';

class AnalysisModel {
  /**
   * Create a new analysis record
   */
  create(analysisData) {
    const db = getDatabase();
    const stmt = db.prepare(`
      INSERT INTO analysis (
        session_id, agent_id, analysis_type, status,
        findings, recommendations, severity, category
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      analysisData.session_id || null,
      analysisData.agent_id,
      analysisData.analysis_type,
      analysisData.status || 'pending',
      JSON.stringify(analysisData.findings || []),
      JSON.stringify(analysisData.recommendations || []),
      analysisData.severity || null,
      analysisData.category || null
    );

    return this.findById(result.lastInsertRowid);
  }

  /**
   * Update analysis status and results
   */
  update(id, updates) {
    const db = getDatabase();

    const fields = [];
    const params = [];

    if (updates.status !== undefined) {
      fields.push('status = ?');
      params.push(updates.status);
    }

    if (updates.findings !== undefined) {
      fields.push('findings = ?');
      params.push(JSON.stringify(updates.findings));
    }

    if (updates.recommendations !== undefined) {
      fields.push('recommendations = ?');
      params.push(JSON.stringify(updates.recommendations));
    }

    if (updates.severity !== undefined) {
      fields.push('severity = ?');
      params.push(updates.severity);
    }

    if (updates.category !== undefined) {
      fields.push('category = ?');
      params.push(updates.category);
    }

    if (fields.length === 0) return this.findById(id);

    params.push(id);
    const stmt = db.prepare(`UPDATE analysis SET ${fields.join(', ')} WHERE id = ?`);
    stmt.run(...params);

    return this.findById(id);
  }

  /**
   * Find analysis by ID
   */
  findById(id) {
    const db = getDatabase();
    const stmt = db.prepare(`
      SELECT an.*, a.agent_key, s.session_key
      FROM analysis an
      JOIN agents a ON a.id = an.agent_id
      LEFT JOIN sessions s ON s.id = an.session_id
      WHERE an.id = ?
    `);
    const analysis = stmt.get(id);

    if (analysis) {
      analysis.findings = JSON.parse(analysis.findings || '[]');
      analysis.recommendations = JSON.parse(analysis.recommendations || '[]');
    }

    return analysis;
  }

  /**
   * List analyses with filters
   */
  list(filters = {}) {
    const db = getDatabase();

    let query = `
      SELECT an.*, a.agent_key, s.session_key
      FROM analysis an
      JOIN agents a ON a.id = an.agent_id
      LEFT JOIN sessions s ON s.id = an.session_id
      WHERE 1=1
    `;
    const params = [];

    if (filters.agent_key) {
      query += ' AND a.agent_key = ?';
      params.push(filters.agent_key);
    }

    if (filters.session_key) {
      query += ' AND s.session_key = ?';
      params.push(filters.session_key);
    }

    if (filters.analysis_type) {
      query += ' AND an.analysis_type = ?';
      params.push(filters.analysis_type);
    }

    if (filters.severity) {
      query += ' AND an.severity = ?';
      params.push(filters.severity);
    }

    if (filters.status) {
      query += ' AND an.status = ?';
      params.push(filters.status);
    }

    query += ' ORDER BY an.created_at DESC';
    query += ' LIMIT ? OFFSET ?';
    params.push(filters.limit || 50);
    params.push(filters.offset || 0);

    const stmt = db.prepare(query);
    const analyses = stmt.all(...params);

    return analyses.map(a => ({
      ...a,
      findings: JSON.parse(a.findings || '[]'),
      recommendations: JSON.parse(a.recommendations || '[]')
    }));
  }

  /**
   * Count analyses with filters
   */
  count(filters = {}) {
    const db = getDatabase();

    let query = `
      SELECT COUNT(*) as count
      FROM analysis an
      JOIN agents a ON a.id = an.agent_id
      WHERE 1=1
    `;
    const params = [];

    if (filters.agent_key) {
      query += ' AND a.agent_key = ?';
      params.push(filters.agent_key);
    }

    if (filters.severity) {
      query += ' AND an.severity = ?';
      params.push(filters.severity);
    }

    const stmt = db.prepare(query);
    return stmt.get(...params).count;
  }

  /**
   * Get latest analysis for a session
   */
  getLatestForSession(sessionId) {
    const db = getDatabase();
    const stmt = db.prepare(`
      SELECT an.*, a.agent_key, s.session_key
      FROM analysis an
      JOIN agents a ON a.id = an.agent_id
      LEFT JOIN sessions s ON s.id = an.session_id
      WHERE an.session_id = ?
      ORDER BY an.created_at DESC
      LIMIT 1
    `);

    const analysis = stmt.get(sessionId);

    if (analysis) {
      analysis.findings = JSON.parse(analysis.findings || '[]');
      analysis.recommendations = JSON.parse(analysis.recommendations || '[]');
    }

    return analysis;
  }

  /**
   * Get summary statistics for an agent
   */
  getSummaryForAgent(agentId) {
    const db = getDatabase();
    const stmt = db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical_count,
        SUM(CASE WHEN severity = 'warning' THEN 1 ELSE 0 END) as warning_count,
        SUM(CASE WHEN severity = 'info' THEN 1 ELSE 0 END) as info_count
      FROM analysis
      WHERE agent_id = ?
    `);

    return stmt.get(agentId);
  }
}

export default new AnalysisModel();
