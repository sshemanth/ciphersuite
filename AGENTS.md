# CipherSuite

Multi-company business suite: one Node.js server (Express + Vite + React 19 + Tailwind 4) with a local SQLite database (`node:sqlite`, Node 22.13+).

- `server.ts` starts the app. API routes are in `server/app.ts`, the schema in `server/db.ts`, demo data in `server/seed.ts`.
- The frontend lives in `src/`. Each department's tables, columns and form fields are defined in `src/config/moduleRegistry.ts`.
- Every business table carries a `company_id`. Every query must filter by the signed-in user's company.

## Commands

- `npm run dev`: development server on http://localhost:3000
- `npm test`: automated tests
- `npm run lint`: type check
- `npm run build`: production build into `dist/`

## Agent skills

### Issue tracker

Issues live in GitHub Issues for sshemanth/bizz-suite, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root, created when needed. See `docs/agents/domain.md`.
