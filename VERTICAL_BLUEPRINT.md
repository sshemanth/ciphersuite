# CIPHERSUITE MULTI-VERTICAL ARCHITECTURE BLUEPRINT (`VERTICAL_BLUEPRINT.md`)

**Status:** Approved for Phase 2–4 Execution  
**Architect:** Argon (Lead Decision Agent)  
**Target Verticals:** `general` | `real_estate` | `construction`  
**Security Posture:** Zero-Trust Multi-Tenant (`company_id`) + Row-Level External Stakeholder Isolation

---

## 1. System Architecture Overview

```mermaid
flowchart TD
    subgraph Tenant["Unified Company Workspace (company_id)"]
        VC["Vertical Config Engine\n(industry_vertical, terminology_map, custom_fields_schema, doc_templates)"]
        
        subgraph Internal["Internal ERP Staff (admin, manager, staff)"]
            MOD["9 Core Modules + Vertical Extensions\n(Inventory Matrix, BOQ, Demand Letters, RA Bills)"]
        end
        
        subgraph RE_Portal["Real Estate External Portals"]
            BRK["Broker Portal (role: broker)\n• Duplicate Lead Conflict Gate\n• Live Unit Matrix\n• Commission Ledger"]
            BUY["Buyer Portal (role: buyer)\n• Booked Unit & Cost Sheet\n• Milestone Payment Schedule\n• Snag Ticket Desk"]
        end
        
        subgraph CONST_Portal["Construction External Portals"]
            ENG["Site Engineer Mobile UI (role: site_engineer)\n• Daily Progress Reports (DPR + Photos)\n• Labour Muster Roll\n• Site Material Request"]
            VND["Vendor / Subcontractor Portal (role: vendor_subcontractor)\n• Assigned POs\n• RA Bill & Measurement Submission"]
            ARC["Architect / Consultant Portal (role: architect_consultant)\n• Drawing Revisions\n• RFI Inspection Checklists & Sign-off"]
        end
    end

    VC --> Internal
    VC --> RE_Portal
    VC --> CONST_Portal
```

---

## 2. Database Schema & Migration Contracts (`server/db.ts`)

All tables MUST enforce `company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE` and support zero-fork extensibility via `custom_fields TEXT NOT NULL DEFAULT '{}'` (JSONB representation in SQLite).

### 2.1 Core Table Upgrades (`companies` & `users`)

1. **`companies` Table Columns (via idempotent `ALTER TABLE` inspection in `initializeSchema`):**
   - `industry_vertical TEXT NOT NULL DEFAULT 'general'` — Enum: `'general' | 'real_estate' | 'construction'`
   - `terminology_map TEXT NOT NULL DEFAULT '{}'` — JSON object mapping standard module/entity keys to tenant/vertical terminology
   - `custom_fields_schema TEXT NOT NULL DEFAULT '{}'` — JSON object mapping entity keys (e.g., `re_units`, `const_dprs`, `deals`) to an array of custom field definitions:
     ```json
     {
       "re_units": [
         { "key": "facing", "label": "Compass Facing", "type": "select", "options": ["East", "West", "North", "South"], "required": false },
         { "key": "rera_carpet_id", "label": "RERA Carpet ID", "type": "text", "required": false }
       ]
     }
     ```

2. **`users` Table Role Constraint Upgrade:**
   - Safely migrate `users.role` check constraint to support both internal and external stakeholder roles:
     ```sql
     role TEXT NOT NULL CHECK (role IN (
       'admin',
       'manager',
       'staff',
       'broker',
       'buyer',
       'site_engineer',
       'vendor_subcontractor',
       'architect_consultant'
     ))
     ```

### 2.2 Real Estate Vertical Extension Tables

1. **`re_units` (Floor 05 Inventory Extension — Hierarchical Project -> Tower -> Floor -> Unit/Plot):**
   ```sql
   CREATE TABLE IF NOT EXISTS re_units (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     project_name TEXT NOT NULL,
     tower_name TEXT NOT NULL,
     floor_number INTEGER NOT NULL DEFAULT 1,
     unit_number TEXT NOT NULL,
     unit_type TEXT NOT NULL DEFAULT '3BHK',
     carpet_area_sqft REAL NOT NULL DEFAULT 0,
     base_price REAL NOT NULL DEFAULT 0,
     status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Blocked', 'Booked', 'Sold')),
     booked_by_buyer_id TEXT DEFAULT '',
     booked_by_buyer_name TEXT NOT NULL DEFAULT '',
     broker_id TEXT DEFAULT '',
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

2. **`re_broker_leads` (Floor 01 CRM Extension — Broker Lead Registration & Commission Tracking):**
   ```sql
   CREATE TABLE IF NOT EXISTS re_broker_leads (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     broker_user_id TEXT NOT NULL,
     broker_name TEXT NOT NULL,
     lead_name TEXT NOT NULL,
     lead_email TEXT NOT NULL,
     lead_phone TEXT NOT NULL,
     interested_project TEXT NOT NULL DEFAULT '',
     unit_id TEXT DEFAULT '',
     stage TEXT NOT NULL DEFAULT 'Registered' CHECK (stage IN ('Registered', 'Site_Visit', 'Negotiation', 'Booked', 'Rejected')),
     deal_value REAL NOT NULL DEFAULT 0,
     commission_pct REAL NOT NULL DEFAULT 2.0,
     commission_amount REAL NOT NULL DEFAULT 0,
     commission_status TEXT NOT NULL DEFAULT 'Pending' CHECK (commission_status IN ('Pending', 'Approved', 'Paid')),
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

3. **`re_payment_schedules` (Floor 03 Finance Extension — Milestone Demand Letters & Receipts):**
   ```sql
   CREATE TABLE IF NOT EXISTS re_payment_schedules (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     unit_id TEXT NOT NULL,
     unit_number TEXT NOT NULL,
     buyer_user_id TEXT NOT NULL,
     buyer_name TEXT NOT NULL,
     milestone_name TEXT NOT NULL,
     percentage REAL NOT NULL DEFAULT 10,
     amount REAL NOT NULL DEFAULT 0,
     due_date TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Demand_Raised', 'Paid', 'Overdue')),
     receipt_number TEXT NOT NULL DEFAULT '',
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

4. **`re_snag_tickets` (Floor 07 Support Extension — Buyer Handover Snag List):**
   ```sql
   CREATE TABLE IF NOT EXISTS re_snag_tickets (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     unit_id TEXT NOT NULL,
     unit_number TEXT NOT NULL,
     buyer_user_id TEXT NOT NULL,
     buyer_name TEXT NOT NULL,
     category TEXT NOT NULL DEFAULT 'Civil',
     description TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In_Progress', 'Resolved', 'Verified')),
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

### 2.3 Construction Vertical Extension Tables

1. **`const_boq_items` (Floor 06 Projects & Floor 05 Site Store Inventory Extension):**
   ```sql
   CREATE TABLE IF NOT EXISTS const_boq_items (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     project_name TEXT NOT NULL,
     item_code TEXT NOT NULL,
     description TEXT NOT NULL,
     uom TEXT NOT NULL DEFAULT 'CUM',
     total_estimated_qty REAL NOT NULL DEFAULT 0,
     executed_qty REAL NOT NULL DEFAULT 0,
     unit_rate REAL NOT NULL DEFAULT 0,
     site_store_stock REAL NOT NULL DEFAULT 0,
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

2. **`const_dprs` (Floor 06 Projects Extension — Site Engineer Daily Progress, Muster Roll & Material Request):**
   ```sql
   CREATE TABLE IF NOT EXISTS const_dprs (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     project_name TEXT NOT NULL,
     engineer_user_id TEXT NOT NULL,
     engineer_name TEXT NOT NULL,
     report_date TEXT NOT NULL,
     weather TEXT NOT NULL DEFAULT 'Clear',
     work_summary TEXT NOT NULL,
     completed_qty REAL NOT NULL DEFAULT 0,
     boq_item_id TEXT DEFAULT '',
     skilled_labour_count INTEGER NOT NULL DEFAULT 0,
     unskilled_labour_count INTEGER NOT NULL DEFAULT 0,
     material_requested TEXT NOT NULL DEFAULT '',
     material_qty REAL NOT NULL DEFAULT 0,
     photo_urls TEXT NOT NULL DEFAULT '[]',
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

3. **`const_ra_bills` (Floor 03 Finance Extension — Subcontractor Running Account Bills):**
   ```sql
   CREATE TABLE IF NOT EXISTS const_ra_bills (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     vendor_user_id TEXT NOT NULL,
     vendor_name TEXT NOT NULL,
     po_number TEXT NOT NULL,
     project_name TEXT NOT NULL,
     bill_number TEXT NOT NULL,
     work_description TEXT NOT NULL,
     measured_qty REAL NOT NULL DEFAULT 0,
     uom TEXT NOT NULL DEFAULT 'CUM',
     gross_amount REAL NOT NULL DEFAULT 0,
     retention_pct REAL NOT NULL DEFAULT 5.0,
     net_payable REAL NOT NULL DEFAULT 0,
     status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Verified', 'Approved', 'Paid', 'Rejected')),
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

4. **`const_rfis` (Floor 06 Projects Extension — Architect Drawings & Inspection Checklists):**
   ```sql
   CREATE TABLE IF NOT EXISTS const_rfis (
     id TEXT PRIMARY KEY,
     company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
     project_name TEXT NOT NULL,
     rfi_code TEXT NOT NULL,
     drawing_number TEXT NOT NULL,
     revision_code TEXT NOT NULL DEFAULT 'Rev-0',
     title TEXT NOT NULL,
     location_grid TEXT NOT NULL DEFAULT '',
     checklist_json TEXT NOT NULL DEFAULT '[]',
     architect_user_id TEXT DEFAULT '',
     architect_name TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'Pending_Inspection' CHECK (status IN ('Pending_Inspection', 'Approved', 'Corrections_Required', 'Rejected')),
     signoff_notes TEXT NOT NULL DEFAULT '',
     signed_off_at TEXT DEFAULT '',
     custom_fields TEXT NOT NULL DEFAULT '{}',
     created_at TEXT NOT NULL
   );
   ```

### 2.4 Zero-Fork Document Template Engine Table

```sql
CREATE TABLE IF NOT EXISTS doc_templates (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  template_type TEXT NOT NULL CHECK (template_type IN ('cost_sheet', 'demand_letter', 'purchase_order', 'ra_bill')),
  name TEXT NOT NULL,
  html_template TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

---

## 3. Zero-Trust RBAC Permission & Row-Level Isolation Matrix

| Role | Type | Permitted Surface | Row-Level Isolation Predicate (`WHERE company_id = ? AND ...`) | Permitted Mutations |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | Internal | Full ERP + All Vertical Suites + Customizer | `company_id = :companyId` | Full CRUD across all modules, vertical configs, templates, and team |
| `manager` | Internal | Permitted ERP Modules + Vertical Suites | `company_id = :companyId` | Create, Read, Update, Approve RA Bills / Bookings / Commissions |
| `staff` | Internal | Permitted ERP Modules + Vertical Suites | `company_id = :companyId` | Create, Read, Update (No Delete) |
| `broker` | External (RE) | Broker Portal (`verticals` view) | `re_units`: `company_id = :companyId`<br>`re_broker_leads`: `company_id = :companyId AND broker_user_id = :userId` | `POST /api/verticals/real-estate/broker-leads` (with company-wide duplicate phone/email conflict gate) |
| `buyer` | External (RE) | Buyer Portal (`verticals` view) | `re_units`: `company_id = :companyId AND booked_by_buyer_id = :userId`<br>`re_payment_schedules`: `company_id = :companyId AND buyer_user_id = :userId`<br>`re_snag_tickets`: `company_id = :companyId AND buyer_user_id = :userId` | `POST /api/verticals/real-estate/snags` (only for own booked unit); render Cost Sheet / Demand Letter / Receipt PDF |
| `site_engineer` | External (Const) | Site Engineer Mobile DPR Portal | `const_boq_items`: `company_id = :companyId`<br>`const_dprs`: `company_id = :companyId` | `POST /api/verticals/construction/dprs` (logs DPR, muster roll, material request, increments BOQ `executed_qty`) |
| `vendor_subcontractor` | External (Const) | Vendor / Subcontractor Portal | `inv_purchase_orders`: `company_id = :companyId AND supplier_name = :userFullName`<br>`const_ra_bills`: `company_id = :companyId AND vendor_user_id = :userId` | `POST /api/verticals/construction/ra-bills` (computes `net_payable = gross_amount * (1 - retention_pct/100)`) |
| `architect_consultant` | External (Const) | Architect / Consultant Portal | `const_rfis`: `company_id = :companyId` | `POST /api/verticals/construction/rfis` (create drawing/RFI), `PUT /api/verticals/construction/rfis/:id/signoff` |

> **CRITICAL SECURITY INVARIANT:** External roles (`broker`, `buyer`, `site_engineer`, `vendor_subcontractor`, `architect_consultant`) MUST be blocked (`403 Forbidden`) from generic internal ERP endpoints (`/api/modules/:moduleKey/:entityKey`, `/api/analytics`, `/api/team`, `/api/audit-logs`) unless explicitly authorized. All external portal interactions go through `/api/verticals/*` endpoints that enforce strict `company_id` AND actor ownership filters.

---

## 4. REST API Contract Specification (`server/app.ts`)

### 4.1 Vertical Provisioning & Customisation Endpoints
- `GET /api/verticals/config` (`requireAuth`)
  - Returns `{ industryVertical, terminologyMap, customFieldsSchema, templates }`.
- `PUT /api/verticals/config` (`requireAuth`, `requireAdmin`)
  - Body: `{ industryVertical?: 'general' | 'real_estate' | 'construction', terminologyMap?: Record<string, string>, customFieldsSchema?: Record<string, CustomFieldDef[]>, seedVerticalData?: boolean }`
  - Updates `companies`, optionally seeds vertical-specific demo data, workflow automation rules, and default HTML templates, and returns updated config.
- `PUT /api/verticals/templates/:id` (`requireAuth`, `requireAdmin`)
  - Body: `{ name, htmlTemplate }`
  - Updates tenant's custom HTML-to-PDF template (`cost_sheet`, `demand_letter`, `purchase_order`, `ra_bill`).
- `POST /api/verticals/render-document` (`requireAuth`)
  - Body: `{ templateType: 'cost_sheet' | 'demand_letter' | 'purchase_order' | 'ra_bill', recordId: string }`
  - Enforces tenant + stakeholder ownership on `recordId`, interpolates record variables into the tenant's HTML template, and returns `{ html, title, templateType }` ready for print/PDF export.

### 4.2 Real Estate Suite Endpoints
- `GET /api/verticals/real-estate/overview` (`requireAuth`, allowed for `admin`, `manager`, `staff`, `broker`, `buyer`)
  - Returns role-scoped payload:
    - For `admin`/`manager`/`staff`: all `units`, all `brokerLeads`, all `paymentSchedules`, all `snagTickets`.
    - For `broker`: all `units` (with buyer PII redacted), and ONLY `brokerLeads` where `broker_user_id === user.id`.
    - For `buyer`: ONLY `units` where `booked_by_buyer_id === user.id`, ONLY `paymentSchedules` where `buyer_user_id === user.id`, and ONLY `snagTickets` where `buyer_user_id === user.id`.
- `POST /api/verticals/real-estate/units` (`requireAuth`, internal staff/manager/admin only)
  - Creates a property unit in `re_units` with optional `custom_fields`.
- `PATCH /api/verticals/real-estate/units/:id/status` (`requireAuth`, internal staff/manager/admin only)
  - Updates unit status (`Available`, `Blocked`, `Booked`, `Sold`), assigns `booked_by_buyer_id` / `booked_by_buyer_name` / `broker_id`, triggers Floor 09 automation rule (`unit_booked`), and auto-generates default milestone payment schedules when transitioned to `Booked`.
- `POST /api/verticals/real-estate/broker-leads` (`requireAuth`, allowed for `broker`, `admin`, `manager`, `staff`)
  - **Duplicate Conflict Check:** Normalizes `lead_email` (lowercase) and `lead_phone` (digits only). Queries `re_broker_leads` and `crm_contacts` within `company_id`. If a match exists, returns `409 Conflict` with `{ error: 'Duplicate lead conflict: Phone or email is already registered in this workspace.' }`.
  - Otherwise inserts into `re_broker_leads` with `broker_user_id = req.auth.user.id` (or specified broker for admin), calculates `commission_amount = deal_value * (commission_pct / 100)`, and logs an audit entry.
- `POST /api/verticals/real-estate/payment-schedules` (`requireAuth`, internal staff/manager/admin only)
  - Creates a milestone demand letter schedule in `re_payment_schedules` and triggers Floor 09 automation if status is `Demand_Raised`.
- `PATCH /api/verticals/real-estate/payment-schedules/:id` (`requireAuth`, internal staff/manager/admin only)
  - Updates milestone status (`Pending`, `Demand_Raised`, `Paid`, `Overdue`) and generates a `receipt_number` when marked `Paid`.
- `POST /api/verticals/real-estate/snags` (`requireAuth`, allowed for `buyer`, `admin`, `manager`, `staff`)
  - If role is `buyer`, verifies the unit belongs to `buyer_user_id === req.auth.user.id` before creating the snag ticket in `re_snag_tickets`.

### 4.3 Construction Suite Endpoints
- `GET /api/verticals/construction/overview` (`requireAuth`, allowed for `admin`, `manager`, `staff`, `site_engineer`, `vendor_subcontractor`, `architect_consultant`)
  - Returns role-scoped payload:
    - For `admin`/`manager`/`staff`: all `boqItems`, `dprs`, `raBills`, `rfis`, `purchaseOrders`.
    - For `site_engineer`: `boqItems` and `dprs` for `company_id`.
    - For `vendor_subcontractor`: `purchaseOrders` matching vendor and ONLY `raBills` where `vendor_user_id === user.id`.
    - For `architect_consultant`: `rfis` and `boqItems` for `company_id`.
- `POST /api/verticals/construction/boq` (`requireAuth`, internal staff/manager/admin only)
  - Creates a BOQ item in `const_boq_items` with optional `custom_fields`.
- `POST /api/verticals/construction/dprs` (`requireAuth`, allowed for `site_engineer`, `admin`, `manager`, `staff`)
  - Inserts Daily Progress Report into `const_dprs` (with `skilled_labour_count`, `unskilled_labour_count`, `material_requested`, `photo_urls`, `custom_fields`).
  - If `boq_item_id` and `completed_qty > 0` are provided, atomically increments `executed_qty` on `const_boq_items` (`WHERE id = ? AND company_id = ?`).
- `POST /api/verticals/construction/ra-bills` (`requireAuth`, allowed for `vendor_subcontractor`, `admin`, `manager`, `staff`)
  - Inserts Running Account bill into `const_ra_bills` with `vendor_user_id = req.auth.user.id`, auto-computing `net_payable = gross_amount * (1 - retention_pct / 100)`.
- `PATCH /api/verticals/construction/ra-bills/:id/status` (`requireAuth`, internal manager/admin only)
  - Transitions RA bill status (`Verified`, `Approved`, `Paid`, `Rejected`).
- `POST /api/verticals/construction/rfis` (`requireAuth`, allowed for `architect_consultant`, `site_engineer`, `admin`, `manager`, `staff`)
  - Creates drawing revision / RFI inspection checklist in `const_rfis`.
- `PUT /api/verticals/construction/rfis/:id/signoff` (`requireAuth`, allowed for `architect_consultant`, `admin`, `manager`)
  - Updates `status` (`Approved`, `Corrections_Required`, `Rejected`), `signoff_notes`, `architect_user_id`, `architect_name`, and `signed_off_at`.

---

## 5. Frontend & Portal Architecture (`src/`)

1. **Dynamic Terminology & Vertical Switcher:**
   - Extend `Company` and `UserRole` types in `src/types/bizsuite.ts`.
   - `BizSidebar.tsx` displays a dedicated **"Industry Portals & Verticals"** navigation item (`verticals` view) and dynamically applies `company.terminologyMap` labels to sidebar departments.
   - External roles (`broker`, `buyer`, `site_engineer`, `vendor_subcontractor`, `architect_consultant`) automatically land on `verticals` view (`BizVerticalsView.tsx`), tailored to their specific portal.
2. **Unified `BizVerticalsView.tsx` Component Suite:**
   - **Vertical Switcher & Provisioning Bar (Admin):** Switch active vertical (`General ERP`, `Real Estate Suite`, `Construction Suite`), 1-click seed vertical demo data & stakeholder accounts, and open the **Zero-Fork Custom Field & PDF Template Builder**.
   - **Real Estate Suite View:**
     - **Visual Unit Inventory Matrix:** Interactive Tower/Floor grid with color-coded badges (`Available` Emerald, `Blocked` Amber, `Booked` Sky, `Sold` Slate), 1-click status transitions, and custom field badges.
     - **Broker Portal:** Lead registration form with real-time duplicate conflict feedback, live unit availability lookup, and brokerage commission tracker.
     - **Buyer Portal:** Booked unit summary, milestone payment schedule table, 1-click Demand Letter / Cost Sheet PDF preview & print, and Handover Snag Ticket submission form.
   - **Construction Suite View:**
     - **Site Engineer Mobile-First DPR Console:** High-contrast mobile-responsive card layout for logging Daily Progress Reports, BOQ progress quantities, daily skilled/unskilled labour muster rolls, site material requests, and photo attachments.
     - **Vendor / Subcontractor Portal:** Assigned PO list, Running Account (RA) Bill measurement submission form with automatic retention calculation, and payment status tracker.
     - **Architect / Consultant RFI & Drawing Portal:** Drawing revision register and 1-click site inspection checklist sign-off modal.
   - **Admin Zero-Fork Customizer Modal/Tab:**
     - Add custom fields (`key`, `label`, `type`, `options`) to any vertical entity (`re_units`, `re_broker_leads`, `const_dprs`, `const_ra_bills`) which immediately render in the creation forms.
     - Edit HTML-to-PDF templates (`cost_sheet`, `demand_letter`, `purchase_order`, `ra_bill`) with live variable interpolation preview.
