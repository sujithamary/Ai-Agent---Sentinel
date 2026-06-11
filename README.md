# Sentinel-X AI
### Autonomous Intelligence QA Platform

An enterprise-grade AI-powered QA platform that autonomously analyzes, tests, and reports on uploaded frontend web applications using Selenium, Playwright, and Claude AI.

---

## Architecture

```
sentinel-x-ai/
├── frontend/              # React + Tailwind + Framer Motion dashboard
├── backend/               # Node.js + Express + Socket.io API server
├── selenium-framework/    # Java Selenium TestNG automation framework
├── docker-compose.yml     # Full stack container setup
├── start.ps1              # Windows quick-start script
└── start.sh               # Unix/macOS quick-start script
```

---

## Quick Start

### Prerequisites
- Node.js 18+
- Java 11+ (for Selenium framework)
- Maven 3.8+ (for Selenium framework)
- Chrome browser

### 1. Configure API Key

Edit `backend/.env` and set your Anthropic API key:
```
ANTHROPIC_API_KEY=sk-ant-...
```

### 2. Install Dependencies

```powershell
# Windows
.\start.ps1 -InstallDeps

# macOS/Linux
chmod +x start.sh
./start.sh --install
```

### 3. Start the Platform

```powershell
# Windows
.\start.ps1

# macOS/Linux
./start.sh
```

Open **http://localhost:5173** in your browser.

---

## Docker Deployment

```bash
# Set your API key in environment
export ANTHROPIC_API_KEY=sk-ant-...

# Start all services including Selenium Grid
docker-compose up -d

# Open http://localhost:5173
```

---

## How It Works

### Pipeline Steps

1. **Upload** — Drop a `.zip` of your frontend project
2. **Analyze** — AI detects framework (React/Vue/Angular/Next.js/Vite), package manager, routes
3. **Launch** — Installs dependencies, starts dev server, waits for readiness
4. **Discover** — Playwright crawls the UI, maps routes, forms, auth flows
5. **Generate** — Claude AI writes intelligent test scenarios based on discovery
6. **Test** — Executes navigation, form, auth, responsive, accessibility, and performance tests
7. **Report** — Generates HTML + JSON report with prioritized bug intelligence

### Supported Frameworks
| Framework | Detection Method |
|-----------|-----------------|
| React | `react` in dependencies |
| Next.js | `next` in dependencies + `next.config.*` |
| Vue | `vue` in dependencies |
| Angular | `@angular/core` + `angular.json` |
| Vite | `vite.config.*` or `vite` in devDependencies |

---

## Frontend Dashboard Pages

| Page | URL | Description |
|------|-----|-------------|
| Upload Center | `/` | Drag-and-drop project upload |
| Live Console | `/console/:id` | Real-time terminal + AI thinking |
| AI Agent Feed | `/agent/:id` | Activity timeline + route discovery |
| Bug Dashboard | `/bugs` | Severity-ranked bug intelligence |
| Test Reports | `/reports` | Pass/fail results with screenshots |
| Screenshot Viewer | `/screenshots/:id` | Visual regression gallery |
| Execution History | `/history` | All past test runs |
| Analytics | `/analytics` | Trend charts and coverage metrics |

---

## Backend API

### REST Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/upload` | Upload project zip |
| `GET` | `/api/sessions` | List all sessions |
| `GET` | `/api/sessions/:id` | Get session details |
| `POST` | `/api/sessions/:id/start` | Start test pipeline |
| `GET` | `/api/sessions/:id/bugs` | Get detected bugs |
| `GET` | `/api/sessions/:id/screenshots` | Get screenshot list |
| `GET` | `/api/sessions/:id/report` | Get execution report |
| `DELETE` | `/api/sessions/:id` | Delete session |
| `GET` | `/health` | Health check |

### WebSocket Events (Socket.io)

| Event | Direction | Description |
|-------|-----------|-------------|
| `agent:status` | Server→Client | AI thinking/action messages |
| `agent:progress` | Server→Client | Pipeline step progress |
| `test:result` | Server→Client | Individual test outcome |
| `bug:detected` | Server→Client | Bug found during testing |
| `execution:complete` | Server→Client | Full session summary |
| `log:entry` | Server→Client | Timestamped log line |
| `framework:detected` | Server→Client | Framework identification |
| `routes:discovered` | Server→Client | Route discovery update |
| `join:session` | Client→Server | Subscribe to session events |

---

## Selenium Framework

The Java Selenium framework runs as a subprocess invoked by the backend:

```bash
cd selenium-framework
mvn test \
  -DbaseUrl=http://localhost:3000 \
  -Dheadless=true \
  -Droutes='["/","/login","/dashboard"]' \
  -DtestScenarios=path/to/scenarios.json
```

### Test Categories
- **Navigation** — All routes load, no broken links
- **Form Validation** — Empty submit, invalid data, SQL injection, XSS
- **Responsive** — Desktop / Tablet / Mobile viewports
- **Accessibility** — Alt text, form labels, heading hierarchy, keyboard nav
- **AI-Generated** — Dynamic scenarios from Claude's analysis

### Self-Healing Locators
Selector priority: `data-testid` → `aria-label` → `id` → `name` → CSS → text → XPath

---

## Bug Report Schema

Every detected bug includes:

```json
{
  "id": "BUG-001",
  "severity": "High",
  "category": "Form Validation",
  "confidence": 92,
  "module": "LoginPage",
  "description": "Login form accepts empty password",
  "reproSteps": ["Navigate to /login", "Leave password blank", "Click Submit"],
  "expected": "Validation error shown",
  "actual": "Form submits with empty password",
  "hypothesis": "Missing client-side validation on password field",
  "suggestion": "Add required attribute and min-length validation",
  "screenshot": "/screenshots/session-id/bug-001.png",
  "consoleLogs": [],
  "networkErrors": []
}
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend UI | React 18 + TypeScript + Vite |
| Styling | Tailwind CSS + Framer Motion |
| Charts | Recharts |
| Real-time | Socket.io client |
| Backend | Node.js + Express 4 |
| WebSocket | Socket.io server |
| Browser Automation | Playwright (discovery) |
| Test Framework | Java + Selenium + TestNG |
| AI Orchestration | Anthropic Claude API (claude-sonnet-4-6) |
| Reporting | Extent Reports 5 + HTML/JSON |
| Containerization | Docker + Docker Compose |
| Selenium Grid | Selenium Hub + Chrome Node |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Backend server port |
| `ANTHROPIC_API_KEY` | — | **Required** for AI features |
| `CORS_ORIGIN` | `http://localhost:5173` | Frontend origin |
| `SESSION_DIR` | `./sessions` | Test session storage |
| `UPLOAD_DIR` | `./uploads` | Uploaded project storage |
| `MAX_UPLOAD_SIZE_MB` | `500` | Max upload file size |
| `NODE_ENV` | `development` | Environment mode |
