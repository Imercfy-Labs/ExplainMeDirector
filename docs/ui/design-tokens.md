# ExplainMe Director — Design Tokens (Dark Admin)

These tokens aim to match the "Director Page Design.png" look.

---

## Color Palette

### Backgrounds

- page.bg: `#0B0F19`
- header.bg: `linear-gradient(180deg, #121827 0%, #0B0F19 100%)`
- panel.bg: `#121827`
- panel.bg2 (inner): `#0F1524`
- card.bg: `#151C2E`

### Borders / Dividers

- border.subtle: `rgba(255,255,255,0.08)`
- divider: `rgba(255,255,255,0.06)`

### Text

- text.primary: `rgba(255,255,255,0.92)`
- text.muted: `rgba(255,255,255,0.62)`
- text.faint: `rgba(255,255,255,0.45)`

### Accent

- accent.blue: `#4F7CFF`
- accent.green: `#22C55E`
- accent.yellow: `#FACC15`
- accent.red: `#EF4444`

### Pills / Badges

- badge.bg: `rgba(255,255,255,0.08)`
- badge.border: `rgba(255,255,255,0.10)`
- badge.text: `rgba(255,255,255,0.85)`
- warning.bg: `rgba(250,204,21,0.12)`
- warning.border: `rgba(250,204,21,0.22)`
- warning.text: `#FACC15`

---

## Typography

- font: Inter (default if available)
- page title: 16–18px, semibold
- panel title: 14px, semibold
- body: 13px
- muted label: 12px

**Captions overlay (in phone preview):** font size 26–30px, weight 800, color #FACC15, shadow: `0 2px 0 rgba(0,0,0,0.75), 0 6px 18px rgba(0,0,0,0.45)`

---

## Spacing

- page padding: 16px
- panel padding: 12px
- gap between panels: 16px
- card padding: 10–12px
- section spacing: 14px

---

## Radius

- panel radius: 12px
- card radius: 10px
- pill radius: 999px
- phone bezel radius: 28px

---

## Shadows

- panel shadow: `0 10px 30px rgba(0,0,0,0.35)`
- card hover shadow: `0 6px 16px rgba(0,0,0,0.35)`

---

## Buttons

**Heights:** sm 30px, md 34px, lg 38px

- **Primary:** bg accent.blue, text white, hover brighten 8%
- **Secondary:** bg rgba(255,255,255,0.06), border rgba(255,255,255,0.10), hover rgba(255,255,255,0.10)
- **Danger:** bg rgba(239,68,68,0.12), border rgba(239,68,68,0.22), text #EF4444

---

## Chips / Badges

- **Role badge:** HOOK: bg rgba(79,124,255,0.14), text #4F7CFF; EXPLAIN: bg rgba(34,197,94,0.14), text #22C55E; EXAMPLE: bg rgba(250,204,21,0.14), text #FACC15; RECAP: bg rgba(255,255,255,0.10), text rgba(255,255,255,0.75)
- **Shot badge:** FULL/HALF/VISUAL: bg rgba(255,255,255,0.08), border rgba(255,255,255,0.12)
- **Warning badge:** bg warning.bg, border warning.border, text warning.text

---

## Layout Constants

- Left panel width: 340px
- Center panel width: 520px
- Right panel width: 420px
- Header height: 56px
- Footer height: 44px
