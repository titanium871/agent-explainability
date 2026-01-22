import 'dotenv/config';
import { initializeSchema, getDatabase, closeDatabase } from '../src/config/database.js';
import agentModel from '../src/models/agent.js';
import sessionModel from '../src/models/session.js';
import eventModel from '../src/models/event.js';
import logger from '../src/utils/logger.js';

/**
 * Seed database with sample data for testing
 */
async function seed() {
  logger.info('Seeding database with sample data...');

  try {
    initializeSchema();

    // Create sample agent
    const agent = agentModel.upsert({
      agent_key: 'agt_sample_customer_support',
      name: 'Customer Support Bot',
      description: 'AI agent for handling customer support inquiries',
      configuration: {
        model: 'gpt-4',
        temperature: 0.7,
        max_tokens: 2000
      },
      tools: [
        { name: 'search_kb', description: 'Search knowledge base' },
        { name: 'get_order_status', description: 'Get order status by ID' },
        { name: 'create_ticket', description: 'Create support ticket' }
      ]
    });

    logger.info(`Created agent: ${agent.agent_key}`);

    // Create sample sessions
    const sessions = [
      {
        session_key: 'ase_session_001',
        agent_id: agent.id,
        started_at: new Date(Date.now() - 3600000).toISOString(),
        status: 'completed'
      },
      {
        session_key: 'ase_session_002',
        agent_id: agent.id,
        started_at: new Date(Date.now() - 1800000).toISOString(),
        status: 'active'
      }
    ];

    for (const sessionData of sessions) {
      const session = sessionModel.upsert(sessionData);
      logger.info(`Created session: ${session.session_key}`);

      // Create sample events for each session
      const events = generateSampleEvents(session.id);
      const inserted = eventModel.batchCreate(events);
      logger.info(`Created ${inserted} events for session ${session.session_key}`);

      // Update stats
      sessionModel.updateStats(session.id);
    }

    logger.info('Seeding complete!');
  } catch (error) {
    logger.error('Seeding failed', { error: error.message });
    process.exit(1);
  } finally {
    closeDatabase();
  }
}

function generateSampleEvents(sessionId) {
  const baseTime = new Date(Date.now() - 1800000);
  let sequence = 0;

  return [
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'input_message',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000).toISOString(),
      content: { message: 'How do I reset my password?' }
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'reasoning',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000).toISOString(),
      content: { thought: 'User needs help with password reset. I should search the knowledge base for password reset instructions.' }
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'tool_input',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000).toISOString(),
      content: {},
      tool_name: 'search_kb',
      tool_input: { query: 'password reset instructions' }
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'tool_output',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000 + 245).toISOString(),
      content: {},
      tool_name: 'search_kb',
      tool_output: {
        results: [
          { title: 'Password Reset Guide', content: 'To reset your password, click on Forgot Password...' }
        ]
      },
      duration_ms: 245
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'agent_output',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000).toISOString(),
      content: { response: 'To reset your password, please follow these steps:\n1. Click on "Forgot Password" on the login page\n2. Enter your email address\n3. Check your email for a reset link\n4. Click the link and create a new password' }
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'input_message',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 10000).toISOString(),
      content: { message: 'What is my order status for order #12345?' }
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'tool_input',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000).toISOString(),
      content: {},
      tool_name: 'get_order_status',
      tool_input: { order_id: '12345' }
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'tool_output',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000 + 180).toISOString(),
      content: {},
      tool_name: 'get_order_status',
      tool_output: {
        order_id: '12345',
        status: 'shipped',
        tracking_number: 'TRK123456',
        estimated_delivery: '2026-01-25'
      },
      duration_ms: 180
    },
    {
      event_key: `evt_${sessionId}_${sequence++}`,
      session_id: sessionId,
      event_type: 'agent_output',
      sequence_number: sequence,
      timestamp: new Date(baseTime.getTime() + sequence * 1000).toISOString(),
      content: { response: 'Your order #12345 has been shipped! Tracking number: TRK123456. Estimated delivery: January 25, 2026.' }
    }
  ];
}

seed();
