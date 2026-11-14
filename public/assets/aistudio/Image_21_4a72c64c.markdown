---
name: Executive Precision
colors:
  surface: '#f9f9ff'
  surface-dim: '#cfdaf1'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f0f3ff'
  surface-container: '#e7eeff'
  surface-container-high: '#dee9ff'
  surface-container-highest: '#d8e3f9'
  on-surface: '#111c2c'
  on-surface-variant: '#43474e'
  inverse-surface: '#263142'
  inverse-on-surface: '#ebf1ff'
  outline: '#74777f'
  outline-variant: '#c4c6cf'
  surface-tint: '#485f82'
  primary: '#00152f'
  on-primary: '#ffffff'
  primary-container: '#0f2a4a'
  on-primary-container: '#7a92b7'
  inverse-primary: '#b0c8f0'
  secondary: '#186777'
  on-secondary: '#ffffff'
  secondary-container: '#a5eafd'
  on-secondary-container: '#1f6b7b'
  tertiary: '#280d00'
  on-tertiary: '#ffffff'
  tertiary-container: '#481d00'
  on-tertiary-container: '#d97736'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d4e3ff'
  primary-fixed-dim: '#b0c8f0'
  on-primary-fixed: '#001c3a'
  on-primary-fixed-variant: '#304869'
  secondary-fixed: '#aaedff'
  secondary-fixed-dim: '#8cd1e3'
  on-secondary-fixed: '#001f26'
  on-secondary-fixed-variant: '#004e5c'
  tertiary-fixed: '#ffdbc9'
  tertiary-fixed-dim: '#ffb68c'
  on-tertiary-fixed: '#321200'
  on-tertiary-fixed-variant: '#753400'
  background: '#f9f9ff'
  on-background: '#111c2c'
  surface-variant: '#d8e3f9'
typography:
  display-lg:
    fontFamily: Hanken Grotesk
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Hanken Grotesk
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: Hanken Grotesk
    fontSize: 26px
    fontWeight: '600'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Hanken Grotesk
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Hanken Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.005em
  title-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.005em
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-md:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.04em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style
The design system targets enterprise operators, executive leaders, and business managers navigating mission-critical resource management, financial workflows, and operational analytics. It embodies an atmosphere of uncompromising clarity, structural precision, and calm authority.

The aesthetic fuses **Corporate / Modern** discipline with **Architectural Minimalism**. Visual noise, decorative flourishes, and heavy skeuomorphism are replaced by high-density data legibility, deliberate structural alignment, and subtle tonal separation. The emotional response evoked is total operational control, composure under density, and frictionless efficiency.

## Colors
The color palette establishes an executive enterprise environment:
- **Primary (`#0F2A4A` - Deep Oxford Navy):** Anchor for navigation rails, high-priority operational actions, key metrics, and dominant brand surfaces.
- **Secondary (`#1E6B7B` - Slate Cyan):** Used for interactive analytical controls, secondary triggers, data highlights, and workflow progress states.
- **Tertiary (`#D97736` - Amber Ochre):** Applied selectively for alerts requiring executive intervention, pending approvals, operational bottlenecks, and threshold warnings.
- **Neutral (`#5A6578` - Slate Neutral):** Powers the supporting spectrum from crisp cool-white canvas backdrops (`#F8FAFC`) and surface tiers (`#FFFFFF`, `#F1F5F9`) to secondary copy, metadata, and structural divider rules (`#E2E8F0`).

The default mode is **Light**, engineered for maximum readability in high-information-density enterprise daylight settings.

## Typography
The typographic architecture is built on three distinct roles:
- **Headings & Key Metrics (`Hanken Grotesk`):** Provides a crisp, structural, contemporary grotesque feel for dashboard summaries, section headers, and high-impact values.
- **Interface & Operational Text (`Inter`):** Delivers neutral, highly legible reading comfort across enterprise tables, data dense forms, and inline content.
- **Data, Status & Financial Values (`JetBrains Mono`):** Standardizes tabular figures, timestamps, currency representations, SKU identifiers, and status pill badges for rapid ocular scanning.

## Layout & Spacing
The layout follows a fluid-column structural grid anchored by consistent responsive rules:
- **Desktop (1024px+):** 12-column fluid grid, 24px (`1.5rem`) gutters, and 32px (`2rem`) outer canvas margins. Features a persistent 260px left navigation rail that can collapse to a 64px icon dock on medium viewports.
- **Tablet (768px - 1023px):** 8-column grid, 16px (`1rem`) gutters, and 24px outer margins. Side panels convert into slide-over drawers.
- **Mobile (<768px):** 4-column layout, 16px (`1rem`) gutters, 16px (`1rem`) margins. Multi-metric summary cards stack vertically, and tables reflow into structured key-value card rows.

Component spacing strictly aligns to an 8px base grid, using `space-xs` (4px) and `space-sm` (8px) for internal input and chip padding, and `space-md` (16px) to `space-xl` (32px) for card body padding and module separation.

## Elevation & Depth
Depth is communicated through **low-contrast outlines combined with subtle tonal layering**, avoiding dramatic skeuomorphic drops.

- **Level 0 (Canvas):** Base background `#F8FAFC`.
- **Level 1 (Cards, Modules, Tables):** Solid `#FFFFFF` fill with a 1px border in `#E2E8F0` and an ambient, low-opacity shadow (`0 1px 3px rgba(15, 42, 74, 0.04), 0 1px 2px rgba(15, 42, 74, 0.02)`).
- **Level 2 (Dropdowns, Popovers, Floating Filters):** `#FFFFFF` fill, 1px border in `#CBD5E1`, with elevation shadow `0 4px 12px rgba(15, 42, 74, 0.08)`.
- **Level 3 (Modal Dialogs, Slide-over Sheets):** `#FFFFFF` fill with an ambient executive shadow `0 12px 32px rgba(15, 42, 74, 0.14)`. Backdrop is dimmed using `#0F2A4A` at 40% opacity.

## Shapes
The shape system utilizes **Soft (`roundedness: 1`)** geometry.
- Base interactive controls (buttons, text inputs, dropdown triggers, checkboxes) utilize `0.25rem` (4px) corner radii.
- Content containers, metrics widgets, cards, and modal dialogs use `rounded-lg` (`0.5rem` / 8px).
- Status badges, operational tag chips, and avatar containers use `rounded-full` pills to sharply contrast against structured rectangular data surfaces.

## Components

### Buttons
- **Primary:** Solid `#0F2A4A` fill, white typography (`Inter` 14px Semi-Bold), 4px border radius. Height: 36px (compact) or 40px (standard). Padding: `0.5rem 1rem`. Hover: `#1B3E68`.
- **Secondary:** Transparent fill with a 1px `#CBD5E1` border, `#0F2A4A` label. Hover: `#F1F5F9`.
- **Tertiary / Danger:** Ghost style with transparent background or subtle `#FEE2E2` tint for destructive operations, using `#B91C1C` label.

### Form Inputs & Dropdowns
- **Input Fields:** 36px height, 1px `#CBD5E1` border, white background, 8px horizontal padding. Focus state features a crisp 1px `#1E6B7B` ring. Placeholder text styled in `#94A3B8`.
- **Dropdown Triggers:** Matches text inputs with right-aligned chevron icon and clear active item feedback.

### Checkboxes & Radio Buttons
- 16px x 16px dimensions with a 1px border. Checked state fills with `#0F2A4A` featuring an inverted checkmark icon. Radios maintain standard circular geometry.

### Chips & Badges
- **Status Badges:** Pill-shaped (`rounded-full`), `0.25rem 0.625rem` padding, `label-sm` monospaced type. 
  - *Active/Success:* Light emerald tint with dark green text.
  - *Pending/Review:* Amber Ochre tint (`#FEF3C7` / `#92400E`).
  - *Archived/Neutral:* `#F1F5F9` background with `#475569` text.

### Cards & Analytical Widgets
- Pure white `#FFFFFF` surface enclosed by a 1px `#E2E8F0` border. Headers feature a distinct sub-border separating widget metrics or filters from the visualization canvas. Card body padding set to `1.25rem` (`20px`).

### Enterprise Data Tables
- Header row styled with `#F8FAFC` background, 1px bottom border in `#CBD5E1`, with uppercase `label-sm` column titles.
- Alternating row hover state (`#F8FAFC`), 44px row heights, and tabular numerical alignment utilizing `JetBrains Mono`.