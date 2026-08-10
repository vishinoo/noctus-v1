# Noctus — Local Setup & Testing Guide

Everything you need to go from zero to a running app.

---

## What you already have

- **Supabase project** — URL and keys are already in `.env` and `Frontend/.env`
- **Node.js** — needs v18+ (`node -v` to check)
- **Git repo** — all code is here

---

## Step 1 — Run the Supabase SQL

Your database is empty. This creates all 9 tables.

1. Go to **[supabase.com/dashboard](https://supabase.com/dashboard)** → your project
2. Click **SQL Editor** in the left sidebar → **New query**
3. Paste the entire contents of **`docs/supabase-schema.sql`**
4. Click **Run** (green button top-right)
5. You should see "Success. No rows returned."

That's it for the database. No migrations, no seeds needed — the agents are hardcoded in `Backend/data/agents.js`.

---

## Step 2 — Enable Supabase Auth

Still in the Supabase dashboard:

**Email (passwordless OTP) — already works, just verify it's on:**
1. **Authentication** → **Providers** → **Email** → make sure it's **enabled**
2. Set **"Confirm email"** to **OFF** for dev (faster testing — toggle back on for production)

**Google OAuth (optional, for "Sign in with Google"):**
1. **Authentication** → **Providers** → **Google** → enable it
2. You need a Google OAuth client ID — go to [console.cloud.google.com](https://console.cloud.google.com) → APIs & Services → Credentials → Create OAuth 2.0 Client ID
3. Authorized redirect URIs: `https://ncqupzqygjfkmgodxbdk.supabase.co/auth/v1/callback`
4. Paste the Client ID and Secret into Supabase

> **For initial testing, skip Google — email OTP works fine.**

---

## Step 3 — Get a free AI key (Groq)

The app needs at least one AI provider. Groq is free, no credit card.

1. Go to **[console.groq.com](https://console.groq.com)** → sign up → API Keys → Create key
2. Copy the key
3. Open **`Backend/.env`** and paste it:
   ```
   GROQ_API_KEY=gsk_your_key_here
   ```

That's the only key needed to run agents. Everything else (Stripe, Twilio, Slack) is optional.

---

## Step 4 — Install dependencies

Open two terminal windows.

**Terminal 1 — Backend:**
```bash
cd /Users/capitanv/Documents/NOCTUS/Backend
npm install
```

**Terminal 2 — Frontend:**
```bash
cd /Users/capitanv/Documents/NOCTUS/Frontend
npm install
```

---

## Step 5 — Start both servers

**Terminal 1 — Backend (port 4000):**
```bash
cd /Users/capitanv/Documents/NOCTUS/Backend
npm run dev
```

You should see:
```
Noctus backend running on http://localhost:4000
  Supabase: connected
  AI: groq
```

**Terminal 2 — Frontend (port 5173):**
```bash
cd /Users/capitanv/Documents/NOCTUS/Frontend
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)**

---

## Step 6 — Test the flow

### Sign up
1. Enter your email → click Send Code
2. Check your inbox → paste the 6-digit code
3. You're in

### Install an agent
1. **Discover** → pick any free agent (Deep Research, Daily Tech Briefing, etc.)
2. Click **Install** → it appears in **My Agents**

### Connect a credential (email)
1. Go to **Connections**
2. Under **Email (Gmail)** — enter your Gmail address and an App Password
   - To get an App Password: [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) → create one for "Mail"
3. Click **Connect**

### Run an agent
1. **My Agents** → click an agent → **Overview** tab → **Run Now**
2. Watch the **Logs** tab — you'll see each node execute in real time

### Upload a knowledge file
1. **My Agents** → click an agent → **Knowledge** tab
2. Upload a `.txt` or `.csv` — it injects into every AI prompt for that agent

---

## Optional integrations (add when you want them)

Add these to `Backend/.env` one at a time as you need them:

```bash
# SMS (Twilio) — needed for any SMS agent
TWILIO_ACCOUNT_SID=ACxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxx

# Slack notifications
SLACK_BOT_TOKEN=xoxb-xxxxxxxx

# Web search (Brave — free 2k/mo)
BRAVE_SEARCH_API_KEY=BSAxxxxxxxx

# Stripe (billing — needed for paid plans)
STRIPE_SECRET_KEY=sk_test_xxxxxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxx
STRIPE_PRICE_ID_STARTER=price_xxxxxxxx
STRIPE_PRICE_ID_PRO=price_xxxxxxxx
STRIPE_PRICE_ID_BUSINESS=price_xxxxxxxx
```

---

## Verify everything is connected

Hit the health endpoint:
```bash
curl http://localhost:4000/health
```

Should return:
```json
{
  "status": "ok",
  "supabase": true,
  "ai": { "provider": "groq", "model": "llama-3.3-70b-versatile", "free": true }
}
```

If `supabase: false` — check `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `Backend/.env`.
If `ai.provider` is `ollama` — your Groq key isn't being picked up, check for typos.

---

## Common issues

| Problem | Fix |
|---------|-----|
| `Cannot find module` errors | Run `npm install` in the right folder |
| `Invalid token` on API calls | Supabase auth URL/key mismatch — double-check `Frontend/.env` |
| Agent stays `pending_setup` | Connect the required integrations in the Connections page |
| Email not sending | Gmail requires an App Password (not your real password) |
| `usage_logs table not found` | Re-run the SQL in Step 1 |
| Port 4000 already in use | `lsof -ti:4000 \| xargs kill` then restart |

---

## Dev shortcuts

**Skip auth entirely during backend testing:**
Any API call with header `Authorization: Bearer dev-token` skips auth and uses `uid: dev-user-123`. Works in `NODE_ENV=development` only.

```bash
curl -H "Authorization: Bearer dev-token" http://localhost:4000/api/agents/my
```

**Check what's in the database:**
Supabase dashboard → **Table Editor** → pick any table

**Watch live logs:**
The backend console prints every agent execution step, errors, and AI provider used.
