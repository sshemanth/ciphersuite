# CipherSuite

Business software for growing companies. CRM, finance, HR, inventory, projects,
support and hiring live in one workspace, like floors in one building. Each
company's data is kept separate, and each person only sees the departments you
give them.

![CipherSuite landing page](docs/screenshots/landing.png)

## Features

| Department | What it does |
| --- | --- |
| Analytics & Reporting | Live numbers for every department, pipeline by stage, items that need attention |
| Business Assistant | Answers questions about your company's numbers, with or without an AI model |
| CRM & Sales | Contacts and deals moving through Lead, Qualified, Proposal, Negotiation, Won |
| Finance & Accounting | Invoices with net, tax and total worked out on the server, overdue tracking, expenses |
| HR Management | Employees, departments and leave requests |
| Inventory & Procurement | Products, suppliers, stock movements and purchase orders, with low-stock alerts |
| Project Management | Projects and tasks with owners and due dates |
| Customer Support | Tickets with priority, assignee and replies |
| Recruitment & Onboarding | Job openings and candidates. Marking a candidate hired adds them to HR |
| Workflow Automation | Rules like "when a deal is won, create a project task" |
| Team & Access | Invite people, set their role (admin, manager or staff) and their departments, view the audit log |

![Dashboard](docs/screenshots/dashboard.png)

![CRM](docs/screenshots/crm.png)

## Security

- **Separate data per company.** Every business table has a `company_id`, and every query, search, export and automation rule filters by it.
- **Passwords and sessions.** Passwords are hashed with salted scrypt. Session cookies are stored only as SHA-256 hashes and expire after 7 days.
- **Requests.** Changes must come from the same site, sign-in and assistant routes are rate limited, and staff accounts cannot delete records.
- **Audit log.** Sign-ins, permission changes, hires, stock movements and finance changes are recorded per company. CSV exports are protected against formula injection.

## Getting started

You need **Node.js 22.13 or newer** (the app uses Node's built-in SQLite). Check with `node -v`.

```bash
git clone https://github.com/sshemanth/bizz-suite.git
cd bizz-suite
npm install
npm run dev
```

Open http://localhost:3000 and sign in with the demo account:

- Email: `demo@example.com`
- Password: `demo-pass-2468`

On the sign-in page you can also try the demo as an operations manager or as a
sales rep who only sees CRM.

The database is created at `data/bizsuite.db` on first run and filled with demo
data. Delete the `data/` folder to start fresh. (The file keeps the product's old
name, so data saved before the rename is not lost.)

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with live reload |
| `npm run build` | Builds the frontend into `dist/` |
| `npm start` | Production server (run `npm run build` first) |
| `npm test` | Automated tests |
| `npm run lint` | Type check |

## Settings

Copy `.env.example` to `.env` to change settings. Everything is optional.

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | Port for the server |
| `HOST` | `localhost` | Address to listen on. Use `0.0.0.0` to open it to your network |
| `TRUST_PROXY` | empty | Set to `1` only behind a reverse proxy, so visitor addresses are read correctly |
| `AI_BASE_URL` | empty | Base URL of an OpenAI-compatible chat API |
| `AI_MODEL` | empty | Model name for that API |
| `AI_API_KEY` | empty | API key, if your provider needs one |

Without `AI_BASE_URL` and `AI_MODEL`, the Business Assistant answers from your
live data alone. To give it an AI model, any OpenAI-compatible API works:

```bash
# OpenAI
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
AI_API_KEY=your-key

# A free local model with Ollama (no key needed)
AI_BASE_URL=http://localhost:11434/v1
AI_MODEL=llama3.1
```

API keys are read on the server only and never reach the browser.

## Project structure

```
server.ts                 starts the server (Vite in dev, dist/ in production)
server/
  app.ts                  API routes, sign-in, permissions
  db.ts                   SQLite schema and password hashing
  seed.ts                 demo company and records
  assistant.ts            Business Assistant
  domainServices.ts       invoice maths, stock movements, automation rules
  security.ts             session hashing, origin checks, CSV escaping
src/
  App.tsx                 app shell and routing between departments
  components/             screens and shared UI
  config/moduleRegistry.ts  tables, columns and form fields for each department
public/assets/departments/  department illustrations
docs/                     screenshots, design notes and agent docs
```

## Tech stack

React 19, Tailwind CSS 4, Vite 8, Express 4, SQLite (built into Node), TypeScript, lucide icons.
