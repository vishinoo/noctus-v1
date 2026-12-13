# Noctus V1: AI agents for small businesses

> **Archived.** This is the first version of [Noctus](https://noctusai.org). It was replaced by [Noctus V2](https://github.com/vishinoo/noctus-v2) in September 2026 and is no longer maintained.

Noctus V1 let a small business **hire AI agents** that run on their own. You pick an agent from a marketplace (an after-hours call catcher for a plumber, a quote follow-up, a review request) or describe one in plain words. You connect the accounts it needs (Twilio, Gmail, Shopify, HubSpot and others), and it runs on triggers: a missed call, a new order, a schedule. Each agent is a workflow of nodes (triggers, AI steps, actions and decisions) that the engine runs in order against real APIs.

| Home | Discover |
|---|---|
| ![Home: ask Noctus, active agents, needs-attention queue](docs/screenshots/home.jpg) | ![Discover: 74 ready-made tools by industry, priced per run](docs/screenshots/discover.jpg) |
| **Agent page** | **Describe it, we build it** |
| ![After-Hours Call Catcher: what it does, what it needs, price per run](docs/screenshots/agent-detail.jpg) | ![Create: describe an agent and the model wires the workflow](docs/screenshots/create.jpg) |

**What it had**
- A marketplace of 74 ready-made tools and role-based agents, sorted by industry (trades, e-commerce, marketing, sales, support), each priced per run.
- A workflow engine that runs node graphs in order: triggers, AI nodes, conditions, loops, and actions that send SMS and email, update a CRM or touch Shopify.
- "Describe it, we build it": a model designs a 4 to 8 node workflow from a sentence.
- Indy, an assistant that's on every page and can see and edit the workflow you're looking at.
- An encrypted credential vault, OAuth for a dozen apps, inbound webhooks and cron triggers, Stripe billing.
- An AI provider chain that falls back from Groq to Cerebras, Together, Anthropic, OpenAI and Ollama.

**Stack:** React (Vite, Zustand) frontend, Express backend, Supabase (Postgres, auth) in production with a JSON file store for local development, Stripe, deployed on Railway.

**Branches:** `main` is V1 as it stood before V2 replaced it. `noctus_full_v1` is the snapshot before the workforce rework, `vish` and `cyber` are side branches (`cyber` holds security hardening), the `wip-*` branches hold unfinished work that had been set aside (secrets removed), and `archive` keeps an early backend patch.

---

## How it works

```
User installs an agent
  → agent has a workflow (nodes + edges)
  → user connects credentials (Twilio, Gmail, etc.)
  → backend auto-activates the agent when all required creds are present
  → agent runs: trigger fires → nodes execute in topological order
                               → AI nodes call Groq → Cerebras → Together → Anthropic → OpenAI → Ollama
                               → action nodes call real APIs (SMS, email, CRM, Shopify…)
                               → condition nodes branch the path
                               → loop nodes iterate over collections
```

---

## Project structure

```
NOCTUS/
├── docs/
│   ├── SETUP.md              # Step-by-step local setup guide (start here)
│   ├── supabase-schema.sql   # Database schema — run once in Supabase SQL editor
│   └── supabase-usage-logs.sql
│
├── Backend/                  # Express.js API — port 4000
│   ├── server.js             # Entry point — mounts routes, WebSocket servers, billing cron
│   ├── polyfill.cjs          # Node 18 compat shim (required by cheerio/undici)
│   │
│   ├── data/                 # Persistence layer — Supabase in prod, JSON file in dev
│   │   ├── agents.js         # BUILTIN_AGENTS catalog (112 templates) + SPARKS (8 bundles) + marketplace seed
│   │   ├── company.js        # Company context store (Supabase company_profiles + dev-Map fallback)
│   │   ├── goals.js          # Goals store — draft/active/complete/cancelled lifecycle
│   │   ├── store.js          # DB helpers — user, agent, execution log CRUD via Supabase
│   │   ├── fileStore.js      # Local JSON file fallback (dev-db.json) — used when no Supabase
│   │   ├── credentials.js    # AES-256-GCM credential vault (encrypt/decrypt/store/delete)
│   │   ├── contacts.js       # Built-in CRM — contact CRUD, de-duped by email
│   │   ├── memory.js         # Per-agent key-value memory store
│   │   ├── usage.js          # Execution cost tracking for Stripe billing
│   │   └── fileStore.js      # File/document store for agent knowledge base uploads
│   │
│   ├── engine/               # Core execution engine
│   │   ├── executor.js       # Workflow runner — topological sort, node dispatch, KPI tracking
│   │   ├── integrations.js   # Real API handlers: SMS, email, calendar, Slack, Shopify, CRM…
│   │   │                     #   also: buildAiPrompt (50+ prompt types), evaluateCondition, resolveVars
│   │   ├── triggers.js       # Inbound webhooks (Twilio, Telnyx, Shopify, email) + cron scheduler
│   │   ├── mcp.js            # MCP tool protocol — web search, RSS, custom tool calls
│   │   ├── chat.js           # In-house WebSocket chat (WS at /ws/chat)
│   │   └── calls.js          # In-house WebRTC call signaling (WS at /ws/calls)
│   │
│   ├── routes/               # HTTP route handlers (all require Bearer auth except /health)
│   │   ├── company.js        # /api/company/* — company context GET/PUT
│   │   ├── goals.js          # /api/goals/* — AI planner + plan activation (POST creates plan, POST /:id/activate installs agents)
│   │   ├── agents.js         # /api/agents/* — install, run, edit, delete agents; GET /sparks lists Sparks
│   │   ├── auth.js           # /api/auth/*   — Supabase token sync, profile, account deletion
│   │   ├── billing.js        # /api/billing/* — Stripe checkout, subscription management
│   │   ├── credentials.js    # /api/credentials/* — connect/disconnect integrations (encrypted)
│   │   ├── oauth.js          # /api/oauth/* + /oauth/* — OAuth2 flows (Google, Slack, HubSpot…)
│   │   ├── workflow.js       # /api/workflow/* — test nodes, fetch logs, agent memory, MCP tools
│   │   ├── onboarding.js     # /api/onboarding/* — AI-powered agent recommendations from biz description
│   │   ├── chat.js           # /api/chat/* — room listing, message history
│   │   ├── contacts.js       # /api/contacts/* — contact CRUD, CSV export
│   │   ├── documents.js      # /api/documents/* — knowledge base file upload per agent
│   │   └── stripe.js         # /webhooks/stripe — Stripe event handler (checkout, subscription)
│   │
│   ├── middleware/
│   │   ├── auth.js           # verifyToken — validates Supabase JWT, dev-token bypass in dev
│   │   └── security.js       # Helmet CSP, CORS, rate limiters, request ID stamping
│   │
│   └── lib/
│       ├── supabase.js       # Supabase client singleton (lazy-init, returns null if not configured)
│       └── parseWorkflow.js  # n8n / Zapier JSON import → Noctus workflow format
│
└── Frontend/                 # React + Vite — port 5173
    └── src/
        ├── App.jsx           # Router, PrivateRoute guard, Supabase auth listener
        ├── main.jsx          # React entry point
        ├── lib/
        │   ├── supabase.js   # Supabase client + signInWithGoogle, sendMagicLink, logout helpers
        │   ├── api.js        # Axios instance — auto-attaches Supabase Bearer token to every request
        │   ├── store.js      # Zustand global state (user, setUser)
        │   ├── agentIcons.jsx      # SVG icon map keyed by agent category
        │   └── integrationIcons.jsx # SVG icon map keyed by integration name
        ├── components/
        │   ├── AppShell.jsx  # Sidebar nav + layout wrapper
        │   └── NodeEditor.jsx # Visual workflow editor — drag nodes, draw edges, edit scripts
        └── pages/
            ├── AuthPage.jsx           # Magic link + Google OAuth sign-in
            ├── OnboardingPage.jsx     # Business description → AI recommends agents → tool selection
            ├── HomePage.jsx           # Dashboard: KPI charts, agent status cards, quick-run
            ├── MyAgentsPage.jsx       # Installed agents list with status + run button
            ├── AgentDetailPage.jsx    # Single agent: KPIs, node editor, execution logs, knowledge base
            ├── DiscoverPage.jsx       # Marketplace: browse + install agents by category
            ├── ConnectionsPage.jsx    # Connect integrations (email, SMS, Slack, CRM, Shopify…)
            ├── ProfilePage.jsx        # User profile, avatar, business info
            ├── BillingPage.jsx        # Subscription plans + usage breakdown
            ├── SettingsPage.jsx       # Notification prefs, account deletion
            ├── MarketplaceAgentPage.jsx # Single marketplace agent detail + install
            ├── ProfileSetupPage.jsx   # Post-signup profile completion
            ├── PublishPage.jsx        # Publish a custom agent to the marketplace
            ├── GoalsPage.jsx          # Noctus Core — "I want X" → AI plan → activate agents
            └── CompanyPage.jsx        # Company context editor (injected into every AI call)
```

---

## Key concepts

### Company OS architecture

Noctus is built as a 4-layer company operating system, not just an agent marketplace:

| Layer | What it is | Key file |
|-------|-----------|---------|
| **Company context** | Persistent profile (name, industry, service area, avg job value, target customer) injected into every agent execution as `context.__company` | `data/company.js`, `routes/company.js` |
| **Goals / Noctus Core** | User types a plain-English goal ("Get 20 leads this week"), AI decomposes it into a step-by-step plan using available agents, user approves → agents activate | `routes/goals.js`, `data/goals.js` |
| **Composable agents** | Individual agents with standardized workflow format, can be chained, triggered, and customized | `data/agents.js`, `engine/executor.js` |
| **Sparks** | Pre-built bundles of 3-6 agents organized around a complete business outcome (Lead Machine, Retention Suite, Hiring Pipeline, etc.) | `data/agents.js` → `SPARKS` export |

**Goal lifecycle:** `draft` → user activates → all plan agents install → `active` → user marks complete → `complete` | `cancelled`

**Company context flow:** User fills `/company` → saved to Supabase `company_profiles` → loaded at execution start → injected as `context.__company` → `extractCompanyContext()` prepends it to every AI prompt.

### Agent templates vs. instances
`BUILTIN_AGENTS` (in `data/agents.js`) are *templates* — static definitions with a workflow and metadata. When a user clicks "Install", `installAgent()` in `data/store.js` creates an *instance* in Supabase with its own `instanceId`, `status`, and a copy of the workflow the user can edit.

### Workflow format
```js
{
  nodes: [
    { id: 'n1', type: 'trigger',   label: 'Missed Call',  triggerType: 'missed_call', x: 50,  y: 120 },
    { id: 'n2', type: 'ai',        label: 'Draft Reply',  promptType: 'auto_reply',   x: 220, y: 120 },
    { id: 'n3', type: 'condition', label: 'Interested?',  conditionType: 'qualified', x: 390, y: 120 },
    { id: 'n4', type: 'action',    label: 'Send SMS',     actionType: 'sms',          x: 560, y: 120 },
  ],
  edges: [
    { from: 'n1', to: 'n2' },
    { from: 'n2', to: 'n3' },
    { from: 'n3', to: 'n4', label: 'Yes' },
  ],
}
```

**Node types:** `trigger` | `ai` | `condition` | `action` | `loop`

### Node config fields

| Node type | Key field | Values |
|-----------|-----------|--------|
| `trigger` | `triggerType` | `missed_call`, `sms`, `shopify_order_paid`, `shopify_order_delivered`, `shopify_cart_abandoned`, `email_inbound`, `cron_hourly`, `cron_daily`, `cron_daily_check`, `cron_daily_schedule`, `cron_weekly`, `cron_midweek`, `cron_monthly` |
| `ai` | `promptType` | 70+ types — see `buildAiPrompt()` in `engine/integrations.js` |
| `condition` | `conditionType` | `qualified`, `complex`, `change_found`, `nps_score`, `low_stock`, `sentiment`, `email_type`, `knowledge_confident`, `booking_intent`, `signal_found`, `sentiment_negative`, `score_check`, `churn_risk`, `payment_overdue`, `screened`, `has_anomalies` |
| `action` | `actionType` | `sms`, `email`, `calendar`, `sheets`, `slack`, `scrape`, `crm`, `shopify`, `wait`, `save_contact`, `memory_write`, `memory_read`, `web_search`, `web_fetch`, `rss_fetch`, `mcp`, `agent`, `social_post`, `accounting`, `phone`, `escalate` |
| `loop` | `config.over` | Key name of the array in context to iterate over |

### `{{variable}}` substitution
Any string field in a node's `config` — email `to`, `subject`, `body`; SMS `to`, `body`; Slack `channel`, `text`; Calendar `summary`, `description` — supports `{{variable}}` placeholders. These resolve at runtime from the trigger payload or any previous node's output.

```js
// Example: email to whoever triggered the agent
{ actionType: 'email', config: { to: '{{email}}', subject: 'Hi {{name}}!', body: '{{text}}' } }
```

### Credential bindings
Each agent has `requiredBindings: ['phone', 'calendar']`. When a user connects an integration, the backend re-checks their agents — any agent whose required bindings are now all satisfied flips from `pending_setup` → `active`.

Binding keys: `phone` `email` `slack` `crm` `calendar` `sheets` `ecommerce_platform` `competitor_urls` `knowledge_base` `content_source` `social_accounts` `review_platforms` `hr_system` `accounting` `data_sources` `inventory_system`

### AI provider waterfall
`runAiNode()` in `engine/integrations.js` tries providers in order, using the first one that has an API key set:

1. **Groq** — free, 14,400 req/day, Llama 3.3 70B (`GROQ_API_KEY`)
2. **Cerebras** — free, 1M tokens/day, fastest inference (`CEREBRAS_API_KEY`)
3. **Together AI** — $0.10/1M tokens for 8B, $0.90/1M for 70B (`TOGETHER_API_KEY`)
4. **Anthropic Claude Haiku** — best quality-per-dollar paid (`ANTHROPIC_API_KEY`)
5. **OpenAI GPT-4o Mini** — reliable paid fallback (`OPENAI_API_KEY`)
6. **Ollama** — local dev only, no API key needed (must be running on `:11434`)

Simple classification tasks (classify, filter, route) use the 8B model; generation tasks use 70B.

### In-house systems (no per-use cost)

| System | File | How it works |
|--------|------|-------------|
| **Chat / messaging** | `engine/chat.js` | WebSocket rooms at `/ws/chat`. AI auto-replies when no human is online. SMS falls back to this if Telnyx/Twilio aren't configured. |
| **Browser calls** | `engine/calls.js` | WebRTC signaling at `/ws/calls`. Exchanges SDP/ICE candidates — audio flows peer-to-peer with no server bandwidth cost. |
| **Contacts / CRM** | `data/contacts.js` | Built-in contact store, de-duped by email. Agents write contacts automatically via `save_contact` action nodes. |
| **Agent memory** | `data/memory.js` | Per-agent key-value store. Agents read/write memory across executions. |
| **Web scraping** | `engine/integrations.js` → `runScrapeNode` | Uses cheerio, no paid scraping API. Blocks SSRF to private IP ranges. |
| **Web search / RSS** | `engine/mcp.js` | Built-in tools via the MCP protocol. No external search subscription needed. |

### Execution flow (`engine/executor.js`)
1. Acquire concurrency slot (max 5 per user in-memory, Redis in multi-instance)
2. Load credentials + agent memories into context
3. Topological sort nodes (Kahn's algorithm, O(V+E))
4. Execute each node in order (hard 2-minute deadline):
   - `trigger` → pass through the event payload
   - `ai` → `buildAiPrompt()` → provider waterfall
   - `condition` → `evaluateCondition()` → mark chosen branch in `activeBranch` map
   - `action` → `dispatchAction()` → calls the matching integration handler
   - `loop` → resolves target array from context, exposes `{items, current, count}`
5. Log full execution result to Supabase; update agent KPI counters

### Inbound triggers (`engine/triggers.js`)
External events fire agents via HTTP webhooks or cron:

| Route | Event |
|-------|-------|
| `POST /triggers/twilio/call` | Missed/busy/no-answer call to Twilio number |
| `POST /triggers/twilio/sms` | Inbound SMS to Twilio number |
| `POST /triggers/telnyx/call` | Inbound call via Telnyx |
| `POST /triggers/telnyx/sms` | Inbound SMS via Telnyx |
| `POST /triggers/shopify` | Shopify order/cart events (HMAC-verified) |
| `POST /triggers/email/inbound` | Inbound email from Mailgun/SendGrid/Postmark |
| `POST /triggers/webhook/:instanceId` | Generic webhook (Bearer token auth) |
| Cron: `0 * * * *` | `cron_hourly` |
| Cron: `0 8 * * *` | `cron_daily` |
| Cron: `0 9 * * *` | `cron_daily_check` |
| Cron: `0 10 * * *` | `cron_daily_schedule` |
| Cron: `0 8 * * 1` | `cron_weekly` (Mon) |
| Cron: `0 8 * * 3` | `cron_midweek` (Wed) |
| Cron: `0 9 1 * *` | `cron_monthly` (1st) |

---

## Local setup

> See `docs/SETUP.md` for the full walkthrough including Supabase and optional integrations.

**Quick start:**
```bash
# Backend
cd Backend
cp .env.example .env   # set CREDENTIAL_ENCRYPTION_KEY + GROQ_API_KEY at minimum
npm install
npm run dev            # starts on :4000

# Frontend (separate terminal)
cd Frontend
cp .env.example .env   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev            # starts on :5173
```

**Minimum `.env` (Backend):**
```
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
CREDENTIAL_ENCRYPTION_KEY=<64 hex chars>

GROQ_API_KEY=gsk_...    # free at console.groq.com — enables all AI nodes
```

**Auth dev bypass:** Any API request with `Authorization: Bearer dev-token` in `NODE_ENV=development` skips Supabase auth and uses `uid: dev-user-123`. Useful for testing routes with `curl` or Postman.

---

## Adding a new agent template

1. Add an entry to `BUILTIN_AGENTS` in `Backend/data/agents.js`
2. Set `requiredBindings` to the credential keys it needs
3. Set `triggerType`, `actionType`, `promptType`, `conditionType` on each node
4. If you added a new **`promptType`** → add a `case` in `buildAiPrompt()` in `engine/integrations.js`
5. If you added a new **`actionType`** → add a `case` in `dispatchAction()` in `engine/executor.js` and a handler function in `engine/integrations.js`
6. If you added a new **`conditionType`** → add a `case` in `evaluateCondition()` and a keyword in `inferConditionType()` in `engine/integrations.js`
7. If you added a new **`triggerType`** (cron-based) → add a `cron.schedule()` call in `startCronTriggers()` in `engine/triggers.js`

## Adding a new integration (credential type)

1. Add the credential fields to the `INTEGRATIONS` map in `Frontend/src/pages/ConnectionsPage.jsx`
2. Add field validation in `validateCredential()` in `Backend/routes/credentials.js`
3. Write a handler `run<Name>Node(node, context, credentials)` in `Backend/engine/integrations.js`
4. Export it and add the `case` to `dispatchAction()` in `engine/executor.js`
5. Add a keyword to `inferActionType()` in `engine/executor.js` (used for nodes that predate explicit `actionType`)

## Adding a new OAuth provider

1. Add the provider config to `oauthApiRoutes` and `oauthCallbackRoutes` in `Backend/routes/oauth.js`
2. Add `CLIENT_ID` / `CLIENT_SECRET` env vars to `Backend/.env.example`
3. Add the UI "Connect" button in `Frontend/src/pages/ConnectionsPage.jsx`
