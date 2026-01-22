# Agent Explainability

AI Agent Monitoring & Explainability Platform for Vectara - Provides visibility, auditability, and improvement recommendations for AI agents.

## Overview

This application monitors AI agents running on the Vectara platform by:

- **Extracting events** from Vectara's Agent Events API
- **Organizing data** by agent sessions for easy navigation
- **Providing explainability** through event timelines and reasoning visibility
- **Analyzing behavior** to identify issues and inefficiencies
- **Generating recommendations** for improving agent instructions and tools

## Features

- 📊 **Real-time Event Monitoring** - Poll Vectara API for agent events
- 🔍 **Session Explorer** - Browse and filter agent sessions
- ⏱️ **Event Timeline** - Visualize the flow of agent actions
- 🧠 **Chain-of-Thought Visibility** - See agent reasoning steps
- 🔧 **Tool Usage Analysis** - Track tool invocations and performance
- ⚠️ **Issue Detection** - Identify errors, slow responses, and inefficiencies
- 💡 **Improvement Recommendations** - Actionable suggestions for optimization

## Tech Stack

- **Backend:** Node.js + Express
- **Database:** SQLite (via better-sqlite3)
- **Frontend:** React (planned for Phase 3)

## Getting Started

### Prerequisites

- Node.js 18+
- Vectara account with API access

### Installation

```bash
# Clone the repository
git clone https://github.com/titanium871/agent-explainability.git
cd agent-explainability

# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Edit .env with your Vectara credentials
```

### Configuration

Edit `.env` with your Vectara API credentials:

```env
VECTARA_API_URL=https://api.vectara.io/v2
VECTARA_API_KEY=your_api_key_here
VECTARA_CUSTOMER_ID=your_customer_id
```

### Initialize Database

```bash
npm run init-db
```

### Seed Sample Data (Optional)

```bash
npm run seed
```

### Start the Server

```bash
# Development mode (with auto-reload)
npm run dev

# Production mode
npm start
```

Server runs at `http://localhost:3000`

## API Endpoints

### Health & Sync

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check with Vectara status |
| `/api/sync` | POST | Full sync from Vectara |
| `/api/sync/incremental` | POST | Sync only new data |
| `/api/polling/start` | POST | Start event polling |
| `/api/polling/stop` | POST | Stop event polling |

### Agents

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/agents` | GET | List all agents |
| `/api/agents/:key` | GET | Get agent details with stats |
| `/api/agents/:key/sync` | POST | Sync specific agent |

### Sessions

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/sessions` | GET | List sessions (filterable) |
| `/api/sessions/:key` | GET | Session details |
| `/api/sessions/:key/events` | GET | List session events |
| `/api/sessions/:key/timeline` | GET | Timeline view |
| `/api/sessions/:key/analyze` | GET | Analyze session |
| `/api/sessions/:key/sync` | POST | Sync session events |

### Analysis

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/analysis` | GET | List analyses |
| `/api/analysis/:id` | GET | Analysis details |
| `/api/analysis/run` | POST | Run analysis |

## Event Types

The system tracks these event types from Vectara:

| Event Type | Description |
|------------|-------------|
| `input_message` | User input to the agent |
| `reasoning` | Agent's chain-of-thought |
| `tool_input` | Agent invoking a tool |
| `tool_output` | Tool execution result |
| `agent_output` | Agent's final response |

## Analysis Categories

The analysis engine detects:

- **Instruction Quality** - Unclear instructions causing excessive reasoning
- **Tool Usage** - Repeated calls, inefficient patterns
- **Performance** - Slow tool responses, timeouts
- **Error Handling** - Unhandled errors, poor recovery

## Project Structure

```
agent-explainability/
├── src/
│   ├── index.js              # Express server
│   ├── config/
│   │   ├── database.js       # SQLite setup
│   │   └── vectara.js        # Vectara config
│   ├── services/
│   │   ├── vectara-client.js # API client
│   │   ├── event-ingestion.js# Data sync
│   │   └── session-manager.js# Session logic
│   ├── models/
│   │   ├── agent.js
│   │   ├── session.js
│   │   ├── event.js
│   │   └── analysis.js
│   ├── api/routes/
│   │   ├── agents.js
│   │   ├── sessions.js
│   │   └── analysis.js
│   └── utils/
│       ├── logger.js
│       └── date-helpers.js
├── scripts/
│   ├── init-db.js
│   ├── seed-data.js
│   └── sync-vectara.js
└── data/                     # SQLite database
```

## Roadmap

- [x] Phase 1: Backend infrastructure & Vectara integration
- [ ] Phase 2: Complete REST API & event processing
- [ ] Phase 3: React dashboard
- [ ] Phase 4: Analysis engine
- [ ] Phase 5: Analytics & reporting

## License

MIT
