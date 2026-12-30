# OpenPot Design System (`DESIGN.md`)

## Product and User
OpenPot lets friends, small teams, and communities pool USDC on Solana into one shared virtual card for recurring group expenses like AI subscriptions or servers. One creator opens the pot and holds the virtual card; anyone with the link can inspect deposits, fees, charges, declines, and webhook proofs without creating an account.

## Character
- **Accountable, not bureaucratic**: reads like a clean modern bank statement with zero clutter or legalese.
- **Calm, not sterile**: warm archival paper canvas and crisp carbon ink instead of cold pitch-black neon dashboards.
- **Transparent, not noisy**: every figure explains its source (`Solscan`, `Signed webhook`, `API synced`) while leaving generous negative space around the numbers that matter.

## References
- **Wise receipt & transfer breakdown**: clear top-to-bottom fee transparency showing exactly what was sent, subtracted as fees, and delivered net.
- **Mercury ledger views**: disciplined horizontal hairlines, tabular numerals aligned cleanly on the right edge, and restrained color reserved strictly for status and primary action.
- **Stripe Press / Swiss financial reports**: strong typographic hierarchy on warm paper without decorative shadows, blobs, or rotated gimmicks.

## Tokens
Defined as CSS custom properties and Tailwind v4 `@theme inline` roles in `src/app/globals.css`:
- **Canvas (`--color-canvas`)**: `#f6f4ef` (warm archival paper, zero background pattern)
- **Canvas subtle (`--color-canvas-subtle`)**: `#ede9e0` (table headers, recessed wells, footer band)
- **Surface (`--color-surface`)**: `#ffffff` (primary ledger sheet, forms, card containers)
- **Border (`--color-border`)**: `#dad5c9` (structural hairlines)
- **Border strong (`--color-border-strong`)**: `#b8b09f` (control outlines, active tab edge)
- **Ink (`--color-ink`)**: `#171614` (primary text, masthead rules, strong emphasis)
- **Ink secondary (`--color-ink-secondary`)**: `#524d43` (body prose, metadata)
- **Ink muted (`--color-ink-muted`)**: `#6d665a` (captions, timestamps — >= 4.5:1 on `#ffffff` and `#f6f4ef`)
- **Accent (`--color-accent`)**: `#1a4be0` (Cobalt stamp blue for primary actions, active links, loaded balance)
- **Accent hover (`--color-accent-hover`)**: `#133ab3`
- **Accent soft (`--color-accent-soft`)**: `#ecf1fe`
- **Success (`--color-success`)**: `#0f6f47` / soft `#e7f4ee` (active, completed, balanced, signed webhook)
- **Warning (`--color-warning`)**: `#945400` / soft `#fdf2da` (sandbox, opening, waiting, issuer delta)
- **Danger (`--color-danger`)**: `#b33224` / soft `#fcece9` (declined, underpaid, failed)
- **Frozen (`--color-frozen`)**: `#1e547d` / soft `#e8f1f8` (frozen virtual card)

- **Typography**: `Bricolage Grotesque` (UI and tight display headings, `400..800`) + `IBM Plex Mono` (`400..600`, strictly for tabular dollar amounts, USDC quotes, wallet addresses, card numbers, webhook IDs, timestamps).
- **Scale**: `12 / 14 / 16 / 20 / 24 / 32 / 48` (inputs `16px` on mobile to prevent iOS zoom).
- **Spacing**: 4px grid (`4, 8, 12, 16, 24, 32, 48, 64, 96`). Group spacing tighter inside (`12-16px`) than between groups (`32-64px`).
- **Radius**: `4px` status tags, `6px` inputs and buttons, `10px` sheets and virtual card. Clear hierarchy instead of one radius everywhere.
- **Elevation**: Flat architectural hairlines. No drop-shadow stacks, no neon glows, no rotated cards or stamps.
- **Motion**: `120-180ms ease-out` on explicit properties (`color`, `background-color`, `border-color`, `width`, `opacity`). Zero `transition-all`. Full `prefers-reduced-motion` support.

## Signature
The **two-part perforated reconciliation ledger** paired with the **Cobalt online virtual card**. Part A reconciles `Total paid (USDC) = Issuance & fees + Loaded to virtual card`; Part B reconciles `Net loaded = Spent (net) + Remaining balance`, with proportional stacked bars, an explicit issuer delta check, and source tags (`Signed webhook` vs `API synced`) on every line item.

## Layout Wireframes

### Home (`/`)
Desktop (1440px):
```
[ Header: OpenPot | Pots  Tariff  How it works | Connect  New pot ]
[ Asymmetric Hero:                                                ]
[   H1: One virtual card. A public tab...    | Sample card tab    ]
[   Description + Primary/Secondary CTAs     | Sample equation    ]
[   3-column quiet proof bar                 | (labeled sample)   ]
[ Tariff Band: Heading & note  | 4-col rate table + quick calc    ]
[ Public Pots: Heading + Refresh + Start | Filters + Search       ]
[   Clean 3-column hairline grid (flat, aligned, bottom bar)      ]
[ How a pot reconciles: 3 horizontal hairline columns             ]
[ Footer                                                          ]
```
Mobile (375px): single column, `16px` inputs, stacked hero then sample sheet, 2x2 rate table, stacked pot list.

### Create Pot (`/new`)
Desktop:
```
[ Header ]
[ Back link + H1 + concise description ]
[ Left (1.2fr): Single-column ruled form (blur + submit errors)   ]
[ Right (0.8fr sticky): Virtual card preview + live estimate slip ]
```
Mobile: form first, live estimate slip tucked below (with a compact total line near submit).

### Public Pot & Ledger (`/pot/[slug]`)
Desktop:
```
[ Header ]
[ Breadcrumb | Creator view / Public view toggle (creator only)   ]
[ Masthead: Status, title, purpose | Copy receipt link  Sync      ]
[ Warning / opening payment banners (only when relevant)          ]
[ Reconciliation Sheet: Part A (Deposits) | Part B (Virtual card) ]
[   Perforated goal bar                                           ]
[ Left (1.4fr): Tabbed Binder (Activity | Contributions | Hooks)  ]
[ Right (0.9fr): Virtual card + Creator controls + Sandbox bench  ]
[                + Chip in form / payment ticket                  ]
[ Honest disclosure footer band                                   ]
```
Mobile: masthead stacked, reconciliation Part A above Part B, tabbed ledger with readable row layout (no clipped tables), card and contribute slip stacked cleanly.
