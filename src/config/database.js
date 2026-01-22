import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../data/agent-monitor.db');

let db = null;

export function getDatabase() {
  if (!db) {
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    logger.info(`Database connected: ${dbPath}`);
  }
  return db;
}

export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
    logger.info('Database connection closed');
  }
}

export function initializeSchema() {
  const db = getDatabase();

  // Agents table
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_key TEXT UNIQUE NOT NULL,
      name TEXT,
      description TEXT,
      configuration JSON,
      tools JSON,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_synced_at DATETIME
    )
  `);

  // Sessions table
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_key TEXT UNIQUE NOT NULL,
      agent_id INTEGER NOT NULL,
      started_at DATETIME,
      ended_at DATETIME,
      status TEXT DEFAULT 'active',
      total_events INTEGER DEFAULT 0,
      total_tool_calls INTEGER DEFAULT 0,
      total_tokens_used INTEGER,
      metadata JSON,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (agent_id) REFERENCES agents(id)
    )
  `);

  // Events table
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_key TEXT UNIQUE,
      session_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      sequence_number INTEGER,
      timestamp DATETIME,
      content JSON NOT NULL,
      tool_name TEXT,
      tool_input JSON,
      tool_output JSON,
      duration_ms INTEGER,
      tokens_used INTEGER,
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    )
  `);

  // Analysis table
  db.exec(`
    CREATE TABLE IF NOT EXISTS analysis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER,
      agent_id INTEGER NOT NULL,
      analysis_type TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      findings JSON,
      recommendations JSON,
      severity TEXT,
      category TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES sessions(id),
      FOREIGN KEY (agent_id) REFERENCES agents(id)
    )
  `);

  // Indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sessions_agent ON sessions(agent_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
    CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id);
    CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
    CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
    CREATE INDEX IF NOT EXISTS idx_analysis_agent ON analysis(agent_id);
    CREATE INDEX IF NOT EXISTS idx_analysis_session ON analysis(session_id);
    CREATE INDEX IF NOT EXISTS idx_analysis_type ON analysis(analysis_type);
  `);

  logger.info('Database schema initialized');
}

export default { getDatabase, closeDatabase, initializeSchema };
