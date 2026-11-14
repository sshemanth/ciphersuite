# BizSuite

A multi-company business suite on Django. Each customer company signs up, its
admin gives people access to departments (modules), and every record is kept
separate per company.

"BizSuite" is a placeholder name. Search and replace it when you pick yours.

## What is in here

| Module | What works today |
| --- | --- |
| HR Management | Employees, departments, leave requests |
| CRM & Sales | Contacts, deals with stages, activity log |
| Finance & Accounting | Invoices (net, tax, total, overdue flag), expenses |
| Inventory & Procurement | Products, suppliers, stock movements that update stock, purchase orders |
| Project Management | Projects, tasks with assignee and due date |
| Customer Support | Tickets with priority and assignee, replies |
| Recruitment & Onboarding | Job openings, candidates; marking a candidate "Hired" creates the employee in HR |
| Analytics & Reporting | Live numbers per department, deals-by-stage chart |
| Workflow Automation | Rules: when a deal is won / ticket created / stock low / ..., notify someone or create a task |
| AI Business Assistant | Answers questions from the company's numbers; works with any OpenAI-compatible API, and without one |

Also: company signup, login, team management with three roles, per-user
department access, notifications, search, pagination, an operator admin at
`/admin/`, a health check at `/healthz`, 19 automated tests.

Every module is at "first usable version" depth: list, search, add, edit,
delete. That is a foundation to show customers, not a finished ERP.

## How the code is organised

```
config/        settings.py (all configuration), urls.py (all addresses)
core/          companies, users, roles, and the generic pages every module uses
  registry.py  THE LIST OF MODULES. Start reading here.
  views.py     list / add / edit / delete pages shared by all modules
  forms.py     builds a form for any model, limited to the user's company
  tests.py     the tests
hr/ crm/ finance/ inventory/ projects/ support/ recruitment/
               one folder per module; models.py defines its data
automation/    rules + signals.py, which turns saves into events
analytics/     services.py computes the numbers
assistant/     services.py talks to the AI provider
templates/     the HTML (Django templates + HTMX)
static/        app.css (all styling), fonts, htmx.min.js, the logo
```

Two ideas hold it together:

1. **Every business record has a `company`.** Models inherit from
   `core.models.TenantModel`. Views always filter by the logged-in user's
   company, and forms only offer that company's records in dropdowns.
2. **Pages are generic.** A model listed in `core/registry.py` gets its
   pages automatically. You only write a custom page when a module needs
   something special.

## 1. Run it on your Mac (10 minutes)

You need Python 3.12 or 3.13 (`python3 --version`).

```bash
cd bizsuite
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate        # creates the database (a local SQLite file)
python manage.py seed_demo      # optional: demo company with sample data
python manage.py runserver
```

Open http://localhost:8000 and log in as `demo@example.com` /
`demo-pass-2468`, or click "Create a company account" to start empty.
`sales@example.com` (same password) shows what a staff member with only CRM
access sees.

Run the tests any time with `python manage.py test`.

To use the operator admin, create a superuser:
`python manage.py createsuperuser`, then open http://localhost:8000/admin/.

### Same thing with Docker and PostgreSQL

With Docker Desktop running:

```bash
docker compose -f docker-compose.dev.yml up --build
# in a second terminal, once:
docker compose -f docker-compose.dev.yml exec web python manage.py seed_demo
```

## 2. Put it on GitHub

```bash
git init
git add .
git commit -m "Initial commit"
```

Create an empty **private** repository on github.com, then run the two
commands GitHub shows under "push an existing repository". From then on
`.github/workflows/ci.yml` runs the tests on every push; a green tick means
they passed. Invite your co-founder under Settings > Collaborators.

Working agreement that costs nothing: never push to `main` directly. Create
a branch, open a pull request, the other founder reviews, merge when CI is
green.

## 3. Deploy for free: Render + Neon

Free limits (checked November 2026; they change, so read the providers'
pages): the Render app sleeps after 15 minutes without visitors and takes
about a minute to wake; Neon gives 1 GB and pauses when idle. Good for a
demo and pilots.

1. **Database.** Sign up at neon.com, create a project (choose a region
   near your customers, for example Frankfurt for Germany), and copy the
   connection string that starts with `postgresql://`.
2. **App.** Sign up at render.com with your GitHub account. New >
   Blueprint > select your repository. Render reads `render.yaml`.
3. When asked for `DATABASE_URL`, paste the Neon string. Leave `AI_API_KEY`
   and `AI_MODEL` empty for now.
4. Wait for the first deploy. Your app is at `https://<name>.onrender.com`.
5. Create your operator account: in Render open the service's Shell (if
   your plan has no Shell, run locally with
   `DATABASE_URL=<neon string> python manage.py createsuperuser`).

Every push to `main` now deploys automatically.

Do not use Render's own free PostgreSQL: it is deleted after 30 days.

## 4. Deploy on your own server (when you have one)

For a rented VPS or an Oracle Always Free instance (Ubuntu, with Docker
installed). Point your domain's A record at the server first.

```bash
git clone <your repository> bizsuite && cd bizsuite
cp .env.example .env
nano .env        # set SECRET_KEY, ALLOWED_HOSTS, DOMAIN, POSTGRES_PASSWORD
docker compose up -d --build
docker compose exec web python manage.py createsuperuser
```

Caddy obtains and renews the HTTPS certificate by itself. To update later:
`git pull && docker compose up -d --build`, or use the "Deploy to VPS"
workflow in the Actions tab after adding the three SSH secrets it names.

**Backups are your job on a VPS.** Minimum: a daily cron job running

```bash
docker compose exec -T db pg_dump -U bizsuite bizsuite | gzip > backup-$(date +%F).sql.gz
```

and copying the file off the server. Restore one into a test database
before you rely on it.

## 5. Turn on the AI assistant

Without a key the assistant answers with matching numbers, which is enough
for demos. For real answers, get an API key from a provider with an
OpenAI-compatible API and set three variables (in Render: Environment; on a
VPS: `.env`):

```
AI_BASE_URL=https://api.groq.com/openai/v1
AI_API_KEY=your key
AI_MODEL=a model name from the provider's current list
```

`.env.example` lists the base URLs for Groq, Gemini and a local Ollama.
The assistant only receives summary numbers from departments the asking
user may open, never individual records. Free AI tiers may use prompts for
training, so tell pilot customers, and move to a paid tier or a local model
before production.

## 6. Monitoring (free tiers)

- **UptimeRobot:** add an HTTP monitor for `https://<your app>/healthz`.
  On Render's free plan this also keeps the app awake, but stay within the
  750 free instance hours per month.
- **Sentry:** create a Django project, copy its DSN into `SENTRY_DSN`.

## The interface

The look is defined in one file, `static/app.css`, with no build step and
nothing loaded from other websites: the two fonts (Bricolage Grotesque and
Instrument Sans, both under the SIL Open Font License) and HTMX are in
`static/`. This replaces the Tailwind CSS named in the original plan. You
can still add Tailwind later; it needs a Node build step, which is why I
left it out.

The idea: the company is a building and each department is a floor with its
own colour. That colour marks where you are (sidebar, page heading, tabs,
form edge); everything else is ink on paper.

- **Rebrand:** change the variables at the top of `static/app.css`, the
  department colours and icons in `core/registry.py`, and the logo
  `static/img/floors.svg`.
- **Login picture:** `templates/_door.html` explains how to swap the
  stacked-floors drawing for a photo or generated image.
- **Status colours in tables:** the `GOOD`, `WARN` and `BAD` sets in
  `core/views.py` decide which values get a green, amber or red label.

## How to change things

**Add a field.** Edit the model in `<module>/models.py`, add the field name
to `list_fields` if it should show in the list, then:

```bash
python manage.py makemigrations
python manage.py migrate
```

**Add a model to a module.** Write the class (inherit from `TenantModel`,
set `list_fields`, define `__str__`), add `"app.ModelName"` to that module
in `core/registry.py`, then the two migration commands.

**Add a module.** `python manage.py startapp <name>`, add it to
`INSTALLED_APPS` in `config/settings.py`, write models, add an entry in
`core/registry.py`, migrate.

**Add an automation trigger.** Add it to `Rule.TRIGGERS` in
`automation/models.py` and return it from `event_for` in
`automation/signals.py`.

**Write a custom page.** Copy the pattern of `analytics/views.py`: check
`request.user.has_module(...)`, filter every query by
`request.user.company`, render a template. Add the address to
`config/urls.py`.

The one rule you must never break: **every query filters by company.** Add
a test like those in `TenantIsolationTests` for each custom page.

## Before real customers

This list is what separates the current code from a product you can charge
for. None of it needs money except the domain.

- [ ] Password reset by email (Django has it built in; needs an email
      provider and `EMAIL_BACKEND` settings)
- [ ] Email verification on signup, and rate limiting on login and signup
- [ ] Privacy policy, terms, and a data processing agreement; data export
      and deletion per company (GDPR for EU customers)
- [ ] Automated daily database backups with a tested restore
- [ ] An audit log of who changed what, at least for finance records
- [ ] Invoice PDF output; for German customers, EN 16931 e-invoices
      (XRechnung or ZUGFeRD)
- [ ] Billing (for example Stripe subscriptions) and a plan field on
      `Company`
- [ ] Record detail pages that show related items together (a ticket with
      its replies, a contact with its deals)
- [ ] Have someone other than the author try to break tenant isolation

## Known limits

- Roles are simple: admin, manager, staff, plus a list of departments per
  user. There are no per-record permissions (a CRM user sees all contacts).
- Finance is invoicing and expenses, not double-entry accounting, tax
  filing or payroll.
- Automation runs inside the request. Rules that send email or call other
  systems will need a background queue.
- No file uploads, because free hosts wipe the disk. Add object storage
  first.
- Amounts have no currency field; one currency per company is assumed.
- English only. Django's translation system is switched on, so adding
  German means marking strings and adding a translation file.
