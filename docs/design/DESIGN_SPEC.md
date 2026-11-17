# Design Spec: Modular 7-Department CRM (Light UI)

Status: Phase 1 (design tokens and component contracts). Stitch prototypes follow in Phase 2. No production code is written until the screens are approved.

## 1. Constraints

- Light mode only. No dark sidebars, dark panels or charcoal fills. `#0F172A` is for text and icons only.
- Seven departments, each can be enabled or disabled per workspace.
- Encryption status is shown only when it is true (see §6).
- 3D depth is decoration. It must never be needed to read or operate anything, and it switches off under `prefers-reduced-motion`.

## 2. Tokens

### Colour

| Token | Value | Use |
|---|---|---|
| `canvas` | `#F8FAFC` | App background |
| `surface` | `#FFFFFF` | Cards, tables, drawers |
| `surface-glass` | `rgba(255,255,255,0.85)` + `backdrop-filter: blur(12px)` | Floating cards, lock overlays, top bar |
| `border` | `#E2E8F0` | All 1px borders |
| `text-strong` | `#0F172A` | Headings, key numbers |
| `text-body` | `#475569` | Body copy (7.0:1 on white) |
| `text-muted` | `#64748B` | Captions only, ≥ 12px (4.8:1 on white) |
| `accent` | `#2563EB` | Primary buttons, links, active nav text (5.2:1 on white) |
| `accent-soft` | `#EFF6FF` | Active nav background, selected rows |
| `verified` | `#059669` text on `#ECFDF5` | Encryption-verified badges |
| `warn` | `#B45309` on `#FFFBEB` | Locked / needs-action states |
| `danger` | `#DC2626` on `#FEF2F2` | Destructive actions, decryption failure |

### Elevation (light surfaces)

| Level | Shadow | Use |
|---|---|---|
| 0 | none, border only | Tables, inline panels |
| 1 | `0 1px 2px rgba(15,23,42,0.04)` | Nav items, inputs |
| 2 | `0 8px 24px rgba(15,23,42,0.04)` | Cards, KPI tiles |
| 3 | `0 16px 40px rgba(15,23,42,0.08)` | Hovered/lifted cards, drawers, modals |

### Spacing, radius, type

- Spacing: 8px grid. Steps `4, 8, 12, 16, 24, 32, 48, 64`. (4 is allowed only inside compact controls.)
- Radius: `6` inputs/badges, `10` buttons/nav items, `16` cards, `20` modals/drawers, `999` pills.
- Type: Inter (UI), JetBrains Mono (fingerprints, IDs, amounts in tables).

| Role | Size / line | Weight |
|---|---|---|
| Display (KPI number) | 32 / 40 | 700 |
| H1 page title | 24 / 32 | 700 |
| H2 section | 18 / 28 | 600 |
| Body | 14 / 20 | 400 |
| Label / table header | 12 / 16 | 600, +0.02em |
| Caption | 12 / 16 | 400 |

### Motion and 3D

- Card tilt on hover: max `rotateX/rotateY ±4deg`, `translateZ(8px)`, `perspective: 1000px`, 180ms ease-out. Pointer devices only (`@media (hover:hover)`).
- Department switcher: cards shift on the Z axis (`translateZ(0 → 16px)`) with elevation 2 → 3. No continuous animation.
- `prefers-reduced-motion: reduce` turns all transforms off and keeps elevation changes.

## 3. Departments and gating model

```ts
type DepartmentId =
  | 'sales' | 'marketing' | 'support' | 'finance'
  | 'hr' | 'operations' | 'legal';

interface WorkspaceConfig {
  enabledDepartments: DepartmentId[];   // at least 1
  gatingMode: 'hide' | 'lock';
}
```

| Id | Label | Icon (lucide) | Existing CipherSuite module |
|---|---|---|---|
| `sales` | Sales & Pipeline | `TrendingUp` | `crm` |
| `marketing` | Marketing & Campaigns | `Megaphone` | new |
| `support` | Customer Support | `LifeBuoy` | `support` |
| `finance` | Finance & Billing | `Receipt` | `finance` |
| `hr` | HR & Talent | `Users` | `hr` + `recruitment` |
| `operations` | Operations & Inventory | `Boxes` | `inventory` + `projects` |
| `legal` | Legal & Compliance | `Scale` | new |

Gating rules:

- `hide`: disabled departments do not appear in nav, dashboard or search.
- `lock`: disabled departments appear in nav and on the dashboard with a glass lock overlay and one action, "Enable module". Only admins see the action; other roles see "Ask an admin".
- One config object drives nav, dashboard widgets and route guards.
- **The client config is for display only.** The server already enforces department access (`unlockedDepartments` / `effectiveDepartments` in `server/app.ts`). The client must read its config from the server and never be the only check.

## 4. Component contracts

### 4.1 Workspace configurator (modal, 960px wide)

- Left (2/3): 7 department tiles in a 3-column grid. Each tile: icon, name, one-line description, toggle switch. Elevation 2, lifts to 3 on hover.
- Right (1/3): gating mode as a two-option segmented control ("Hide unselected" / "Lock unselected"), then a live sidebar preview.
- Footer: count ("4 of 7 enabled"), Cancel, Save.
- Rules: Save disabled when 0 departments selected. Toggling a tile updates the preview immediately. Tiles are `role="switch"` with `aria-checked`.

### 4.2 Command dashboard

- Layout: left rail 240px (collapses to 72px), top bar 64px, content max 1280px.
- Top bar: workspace name, search (`⌘K`), encryption status pill, user menu.
- KPI row: one card per enabled department, max 4 per row.
- Reflow by enabled count:

| Enabled | KPI grid | Main area |
|---|---|---|
| 1–2 | 2 columns | Single wide chart + activity list |
| 3–4 | 4 columns | Chart (8 cols) + activity (4 cols) |
| 5–7 | 4 columns, wraps to 2 rows | Chart (8) + activity (4), then department summary row |

- In `lock` mode, locked departments show as one compact row of locked tiles below the KPIs, never mixed into the KPI grid.

### 4.3 Department view: Sales pipeline + record drawer

- Header: title, view switch (Board / Table), filters, "New deal".
- Board: columns Lead, Qualified, Proposal, Negotiation, Won. Cards show company, value, owner avatar, days in stage.
- Drawer: 480px from the right, elevation 3. Sections: Summary, Contact, Encrypted fields, Activity.
- Encrypted field states: `locked` (masked, "Unlock vault" button), `decrypting` (skeleton), `decrypted` (value + small emerald lock icon), `failed` (danger text + retry). Encrypted fields are visually grouped and kept apart from normal actions like Edit or Log call.

## 5. Accessibility

- Text contrast ≥ 4.5:1, UI boundaries ≥ 3:1. Toggle and focus colours checked against `#F8FAFC` and white.
- Focus ring: `2px solid #2563EB`, `2px` offset, on every interactive element.
- Lock overlays keep the underlying tile out of the tab order (`inert`) and expose one focusable "Enable module" button.
- Drawer and modal trap focus, close on Esc and return focus to the trigger.

## 6. Encryption status honesty

CipherSuite does not encrypt CRM records in the browser today. Records are stored server-side and scoped by `company_id`.

- Stitch mockups may show the target "Client-side E2EE · Zero-knowledge vault" states.
- In code, the pill and the encrypted-field states render only when a real client-side key is loaded and fields actually decrypt locally. Until that exists, the header shows a neutral state ("Server-side encryption") or nothing.
- Building real zero-knowledge storage (key derivation, key recovery, which fields are encrypted, what search and reporting lose) is a separate design decision and is out of scope for this UI pass.
