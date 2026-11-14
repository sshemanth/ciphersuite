<p align="center">
  <img src="public/favicon.svg" width="64" height="64" alt="CipherSuite Emblem" />
</p>

<h1 align="center">CipherSuite</h1>

<p align="center">
  <strong>Unified Enterprise Operations &amp; Resource Planning Platform</strong>
</p>

<p align="center">
  <a href="https://ciphersuite.software">
    <img src="https://img.shields.io/badge/Production-ciphersuite.software-0284C7?style=flat-square&logo=googlechrome&logoColor=white" alt="Live Site" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Tailwind-4.x-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind 4" />
  <img src="https://img.shields.io/badge/License-Apache--2.0-blue?style=flat-square" alt="License" />
</p>

---

CipherSuite is an enterprise-grade unified operations platform delivering high-integrity **CRM, Financial Governance, Human Capital, Global Logistics, and Autonomous Workflows**. Designed with strict zero-trust tenant isolation, every organization's data remains cryptographically partitioned while providing a unified executive pane of glass.

👉 **Live Platform:** [https://ciphersuite.software](https://ciphersuite.software)

---

## Visual Architecture

### 1. Enterprise Landing Platform
![CipherSuite Landing Platform](docs/screenshots/landing.png)

### 2. Operational Intelligence & Executive Dashboard
![Executive Analytics Dashboard](docs/screenshots/dashboard.png)

### 3. CRM & Pipeline Governance
![CRM & Pipeline Operations](docs/screenshots/crm.png)

---

## Core Operational Modules

| Module | Enterprise Capability |
| :--- | :--- |
| **Analytics & Telemetry** | Real-time cross-department KPIs, pipeline velocity, capital expenditure, and risk telemetry |
| **Autonomous Assistant** | Context-grounded executive Q&amp;A operating strictly within permitted tenant data boundaries |
| **CRM & Commercial Pipeline** | Account tracking, deal stage governance (Lead, Qualified, Proposal, Negotiation, Won) |
| **Financial Engineering** | Automated invoice calculation (net, tax, total), server-side overdue auditing, and expense tracking |
| **Human Capital (HR)** | Organizational hierarchy, employee records, compensation bands, and leave governance |
| **Procurement & Inventory** | SKU management, multi-supplier registries, stock delta audit trails, and automatic low-stock triggers |
| **Project Orchestration** | Milestone scheduling, task dependencies, owner delegation, and critical-path delivery dates |
| **Customer Support** | Multi-tier ticketing, priority dispatch, SLA escalation, and full thread history |
| **Talent Acquisition** | Candidate lifecycle tracking; marking candidates *Hired* automatically provisions HR personnel records |
| **Workflow Automation** | Event-driven triggers (e.g. *"Deal Won → Initialize Project"*, *"Low Stock → Dispatch Purchase Order"*) |
| **Governance & Access** | Granular RBAC (`admin`, `manager`, `staff`), department delegation, and immutable audit ledgers |

---

## Security & Architecture

* **Zero-Trust Multi-Tenant Isolation**: Every database table enforces foreign-keyed `company_id` partitions. 100% of SQL queries, mutations, searches, and exports strictly filter by the authenticated tenant.
* **Cryptographic Password Security**: Passwords use salted 64-byte `scrypt` digests with `crypto.timingSafeEqual` constant-time verification to prevent timing attacks.
* **Tamper-Proof Sessions**: Session tokens are stored strictly as SHA-256 hashes with 7-day expiration in `HttpOnly; SameSite=Lax; Secure` cookies.
* **CSRF & Origin Enforcement**: Cross-origin mutations (`POST`, `PUT`, `DELETE`) are verified against `Origin` and `Host` headers.
* **Spreadsheet Injection Defense**: CSV exports automatically neutralize formula injection (`=`, `+`, `-`, `@`) with safe delimiters.
* **In-Engine SQLite Performance**: Powered by Node 22's native `DatabaseSync` (`node:sqlite`) with Write-Ahead Logging (`WAL`) for microsecond query response times.

---

## Quick Start (Development)

Requires **Node.js ≥ 22.13.0**. Check your version with `node -v`.

```bash
# Clone the repository
git clone https://github.com/sshemanth/CipherSuite.git
cd CipherSuite

# Install dependencies
npm install

# Start development server with hot-reload
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the pre-seeded enterprise sandbox:

* **Email:** `demo@example.com`
* **Password:** `demo-pass-2468`

---

## Production Deployment

### Option A: Railway (Container & Persistent Storage)
1. Link your GitHub repository (`sshemanth/CipherSuite`) to [Railway](https://railway.app).
2. Attach a **Persistent Volume** mounted at `/app/data` to preserve your SQLite database.
3. Configure your custom domain in Railway Settings.

### Option B: Docker Container
CipherSuite includes a production-ready multi-stage `Dockerfile`:

```bash
# Build production image
docker build -t ciphersuite:latest .

# Run container with persistent data volume
docker run -d -p 3000:3000 -v $(pwd)/data:/app/data --name ciphersuite ciphersuite:latest
```

---

## Platform Commands

| Command | Action |
| :--- | :--- |
| `npm run dev` | Starts local development server with Vite HMR |
| `npm run build` | Compiles optimized production bundle into `dist/` |
| `npm start` | Launches Node.js production server (`tsx server.ts --production`) |
| `npm test` | Runs the automated test suite (security, RBAC, domain services) |
| `npm run lint` | Runs TypeScript static type checking (`tsc --noEmit`) |

---

## Environment Variables

Copy `.env.example` to `.env` to configure optional integrations:

```ini
PORT=3000
HOST=0.0.0.0
NODE_ENV=production
TRUST_PROXY=1

# Optional AI Integration (OpenAI, Groq, Ollama)
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
AI_API_KEY=your_key_here
```

---

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
