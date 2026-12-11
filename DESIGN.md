# DESIGN.md — Kakeibo Mobile

## Visual Direction
- **Mode**: Operate (mobile-first personal finance utility, target width `360–430px`).
- **World**: *Warm Frosted Ledger* — modern glassmorphism grounded in warm Japanese Kakeibo discipline. Never generic purple/indigo SaaS gradients.
- **Core Palette**:
  - Canvas Navy: `#1F2A44` (deep base `#151D30`)
  - Grounding Olive: `#7A8450` (ambient glow & active indicator accents, high-contrast tint `#B7C482` on dark glass)
  - Warm Cream: `#F5EFE0` (primary ink, primary CTA fill with `#1F2A44` ink, specular edge highlights)
- **Glass Hierarchy (Performance-Guarded for 60fps Mobile)**:
  - `.glass-hero`: `rgba(255,255,255,0.14)`, `backdrop-filter: blur(22px) saturate(145%)`, `1px solid rgba(255,255,255,0.25)`, top specular inset highlight, radius `26px`. Max 1 per viewport.
  - `.glass-panel`: `rgba(255,255,255,0.11)`, `backdrop-filter: blur(18px) saturate(135%)`, `1px solid rgba(255,255,255,0.22)`, radius `24px`. Used sparingly for floating bottom navigation and top summary panels.
  - `.glass-sheet`: `rgba(24, 34, 56, 0.88)`, `backdrop-filter: blur(24px) saturate(150%)`, radius `28px 28px 0 0`. Ensures ≥ 7:1 contrast for forms inside bottom sheets.
  - `.glass-tile`: Translucent glass-tinted row/chip (`rgba(255,255,255,0.08)` + `1px solid rgba(245,239,224,0.14)`) **without** extra `backdrop-filter` to keep concurrent GPU blur layers minimal.
  - **Fallback**: `@supports not (backdrop-filter: blur(1px))` swaps to opaque-tinted navy surfaces (`rgba(31,42,68,0.95)`) maintaining full WCAG AA contrast.

## Typography
- **Font Family**: `Plus Jakarta Sans` (bundled locally via `@fontsource/plus-jakarta-sans` for 100% offline PWA rendering, weights 400/500/600/700).
- **Numerals**: All Rupiah values (`Rp 1.250.000`), counts, dates, and percentages enforce `font-variant-numeric: tabular-nums`.
- **Hierarchy Rules**: No uppercase eyebrow kickers above headings; no nested card-inside-card stacks; group items tightly with hairline dividers and generous spacing between sections.

## Semantic & Kakeibo Category Tokens (WCAG AA on Dark Glass)
- Pemasukan: `#9FD49B`
- Pengeluaran: `#F4A292`
- Transfer: `#A3C6EF`
- Peringatan / Hutang: `#F0C674`
- 4 Kategori Kakeibo:
  - `Survival`: `#8FB87B`
  - `Optional`: `#E6B86A`
  - `Culture`: `#8BB8E8`
  - `Extra`: `#E89282`

## Accessibility Floor
- Minimum WCAG 2.2 AA contrast (≥ 4.5:1 normal text, ≥ 3:1 large text & UI controls).
- Minimum touch target `44×44px` for navigation, primary actions, chips, and icon buttons.
- Clear `:focus-visible` ring (`2px solid #F5EFE0`, `offset 2px`) + `scroll-margin-bottom: 120px` so focused controls are never obscured behind bottom navigation.
- Native semantic elements (`<button>`, `<dialog>` / modal ARIA roles, explicit `<label>` associations, `aria-live` status/errors).
