# kadiveetta – design notes

**Feeling:** homely, calm, appetising. Warm cream surfaces, one confident burnt-orange accent, big food photos, very few borders.
**Audience:** neighbours ordering evening snacks on low-cost Android phones, one thumb, often outdoors.

## Principles
1. **One obvious action per screen** – Add, View cart, Place order, Call. Primary actions are large (44–48px) and reachable at the bottom.
2. **Show state, not rules** – a friendly status pill and amber notice instead of an alarm banner; the Place-order button explains *why* it is disabled.
3. **Progress you can see** – order tracking is a six-step tracker with the estimated arrival time front and centre.
4. **Fast on weak phones** – no web fonts, skeleton placeholders, lazy images, tiny JS per role, motion only when the user has not asked for reduced motion.
5. **Accessible by default** – text/background pairs meet WCAG AA (4.5:1), visible focus rings, 44px tap targets on primary controls, labelled icon buttons.

## Tokens (`src/index.css`)
| Token | Value | Use |
|---|---|---|
| `brand` | `#c4470a` | buttons, active nav, links (white on it = 4.9:1) |
| `brand-bright` | `#f06a12` | decoration only (never behind small text) |
| `brand-50/100/200` | `#fff5ed / #ffe8d6 / #ffd0aa` | soft fills, selected states |
| `cream` | `#fffaf5` | page background |
| `ink` / `muted` | `#231a14` / `#6b5d54` | text / secondary text |
| `leaf` | `#15803d` | open, veg, success, call |
Veg / egg / non-veg use the standard Indian food marks (green / amber / red square with dot).

## Reusable pieces
`Button` (default, soft, outline, danger, success; sm/default/lg/icon) · `Card` · `Sheet` (bottom sheet) · `QtyStepper` · `StickyBar` ·
`DishCard` · `ItemSheet` · `OrderProgress` · `Skeleton` · `Avatar` · `TagDot`.
All interface text lives in `src/lib/strings.ts` (ready for Malayalam).

## Staff panels
* **Admin (desktop):** live board (New → In the kitchen → Out for delivery → Done), KPI tiles, 7-day sales bars, a real orders table, and an order screen with a sticky "Next step" panel.
* **Admin (phone):** the same data as tabs + cards; unassigned orders are flagged with an "Assign delivery boy" tag.
* **Makers:** orders grouped *New / Cooking / Ready*, with one-tap "Start all" and "All ready"; late orders turn red after 30 minutes.
* **Delivery:** an on-duty card, one big next action per order (Picked up → Delivered), call and map shortcuts, cash to collect in large type.
* **Shared:** `Stat`, `SectionCard`, `MiniBars` (no chart library), `Skeleton` loading, and icon-led notifications and activity log grouped by day.
