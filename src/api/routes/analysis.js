import { Router } from 'express';
import analysisModel from '../../models/analysis.js';
import agentModel from '../../models/agent.js';
import sessionModel from '../../models/session.js';
import sessionManager from '../../services/session-manager.js';
import logger from '../../utils/logger.js';

const router = Router();

/**
 * GET /api/analysis
 * List analyses with filters
 */
router.get('/', (req, res) => {
  try {
    const filters = {
      agent_key: req.query.agent_key,
      session_key: req.query.session_key,
      analysis_type: req.query.type,
      severity: req.query.severity,
      status: req.query.status,
      limit: parseInt(req.query.limit) || 50,
      offset: parseInt(req.query.offset) || 0
    };

    const analyses = analysisModel.list(filters);
    const total = analysisModel.count(filters);

    res.json({
      analyses,
      total,
      limit: filters.limit,
      offset: filters.offset,
      hasMore: filters.offset + analyses.length < total
    });
  } catch (error) {
    logger.error('Failed to list analyses', { error: error.message });
    res.status(500).json({ error: 'Failed to list analyses' });
  }
});

/**
 * GET /api/analysis/:id
 * Get analysis details
 */
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const analysis = analysisModel.findById(id);

    if (!analysis) {
      return res.status(404).json({ error: 'Analysis not found' });
    }

    res.json(analysis);
  } catch (error) {
    logger.error('Failed to get analysis', { error: error.message });
    res.status(500).json({ error: 'Failed to get analysis details' });
  }
});

/**
 * POST /api/analysis/run
 * Trigger analysis for a session or agent
 */
router.post('/run', async (req, res) => {
  try {
    const { sessionKey, agentKey, analysisType = 'session_review' } = req.body;

    if (!agentKey && !sessionKey) {
      return res.status(400).json({ error: 'Either agentKey or sessionKey is required' });
    }

    // Get agent
    let agent;
    if (agentKey) {
      agent = agentModel.findByKey(agentKey);
    } else if (sessionKey) {
      const session = sessionModel.findByKey(sessionKey);
      if (session) {
        agent = agentModel.findById(session.agent_id);
      }
    }

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // If session analysis requested
    if (sessionKey) {
      const session = sessionModel.findByKey(sessionKey);
      if (!session) {
        return res.status(404).json({ error: 'Session not found' });
      }

      // Run analysis
      const analysisResults = sessionManager.analyzeSession(sessionKey);

      // Store analysis
      const analysis = analysisModel.create({
        session_id: session.id,
        agent_id: agent.id,
        analysis_type: analysisType,
        status: 'completed',
        findings: analysisResults.findings,
        recommendations: generateRecommendations(analysisResults.findings),
        severity: analysisResults.overallSeverity,
        category: analysisResults.findings[0]?.category || 'general'
      });

      return res.json({
        success: true,
        analysisId: analysis.id,
        status: 'completed',
        results: analysis
      });
    }

    // Agent-level analysis (analyze recent sessions)
    const sessions = sessionModel.list({ agent_key: agentKey, limit: 10 });
    const allFindings = [];

    for (const session of sessions) {
      const sessionAnalysis = sessionManager.analyzeSession(session.session_key);
      if (sessionAnalysis?.findings) {
        allFindings.push(...sessionAnalysis.findings);
      }
    }

    // Aggregate findings
    const aggregatedFindings = aggregateFindings(allFindings);

    const analysis = analysisModel.create({
      agent_id: agent.id,
      analysis_type: 'pattern_detection',
      status: 'completed',
      findings: aggregatedFindings,
      recommendations: generateRecommendations(aggregatedFindings),
      severity: aggregatedFindings.some(f => f.severity === 'critical') ? 'critical' :
        aggregatedFindings.some(f => f.severity === 'warning') ? 'warning' : 'info',
      category: 'agent_review'
    });

    res.json({
      success: true,
      analysisId: analysis.id,
      status: 'completed',
      results: analysis
    });
  } catch (error) {
    logger.error('Failed to run analysis', { error: error.message });
    res.status(500).json({ error: 'Failed to run analysis' });
  }
});

/**
 * Aggregate findings from multiple sessions
 */
function aggregateFindings(findings) {
  const grouped = {};

  findings.forEach(f => {
    const key = f.type;
    if (!grouped[key]) {
      grouped[key] = {
        ...f,
        count: 1
      };
    } else {
      grouped[key].count++;
      // Escalate severity if seen multiple times
      if (grouped[key].count > 3 && grouped[key].severity === 'info') {
        grouped[key].severity = 'warning';
      }
      if (grouped[key].count > 5 && grouped[key].severity === 'warning') {
        grouped[key].severity = 'critical';
      }
    }
  });

  return Object.values(grouped).map(f => ({
    ...f,
    message: f.count > 1 ? `${f.message} (occurred ${f.count} times across sessions)` : f.message
  }));
}

/**
 * Generate recommendations based on findings
 */
function generateRecommendations(findings) {
  const recommendations = [];

  findings.forEach(finding => {
    switch (finding.type) {
      case 'repeated_tool_call':
        recommendations.push({
          type: 'tool_improvement',
          priority: 'medium',
          title: 'Optimize Tool Usage',
          description: 'Consider adding caching or improving tool parameters to avoid repeated identical calls.',
          relatedFinding: finding.type
        });
        break;

      case 'errors_detected':
        recommendations.push({
          type: 'error_handling',
          priority: finding.severity === 'critical' ? 'high' : 'medium',
          title: 'Improve Error Handling',
          description: 'Add better error recovery mechanisms or improve agent instructions for handling failures.',
          relatedFinding: finding.type
        });
        break;

      case 'slow_tool_responses':
        recommendations.push({
          type: 'performance',
          priority: 'low',
          title: 'Optimize Tool Performance',
          description: 'Consider adding timeouts, optimizing tool implementations, or adding parallel execution.',
          relatedFinding: finding.type
        });
        break;

      case 'excessive_reasoning':
        recommendations.push({
          type: 'instruction_improvement',
          priority: 'medium',
          title: 'Clarify Agent Instructions',
          description: 'Multiple reasoning steps may indicate unclear instructions. Consider providing more specific guidance.',
          relatedFinding: finding.type
        });
        break;
    }
  });

  return recommendations;
}

export default router;
