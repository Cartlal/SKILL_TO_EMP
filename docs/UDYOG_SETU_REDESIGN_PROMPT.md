# Udyog Setu — Redesign Prompt

Paste everything below the line into Claude Code (or any coding agent) while it is open in the `SKILL_TO_EMP` folder.

---

## PROMPT

You are a senior product designer and front-end engineer. Re-skin the existing React + Vite app in `client/` and rename it **Udyog Setu** (ಉದ್ಯೋಗ ಸೇತು, "the bridge to work"). Do not change behaviour, routes, API calls or i18n keys. This is a visual and branding pass only.

### 1. Why
The current theme is monochrome (`#0a0a0a` on `#efefeb`), has sharp square corners, uppercase monospace labels everywhere and a condensed display font. It feels harsh and unfinished, and it does not look like a product a recruiter, a college or a first-time learner would trust. Make it **professional, calm, warm and credible**, while staying light enough for low-end phones.

### 2. Brand
- Name: **Udyog Setu** (two words, title case). Replace every "Skill//Emp" / "SKILL_TO_EMP" in UI text, `<title>`, `common.brand` in `en.json`, `kn.json` and `hi.json`, the PWA manifest and the icons.
- Kannada brand: ಉದ್ಯೋಗ ಸೇತು. Hindi: उद्योग सेतु.
- Tagline: **"Prove your skill. Cross the bridge to work."**
- Logo: a simple SVG mark of an arch bridge made of two strokes over a baseline, in the primary colour with a saffron keystone. Provide `icon-192.svg` and `icon-512.svg`.
- Voice: plain, respectful, specific. No hype, no invented numbers. Keep the honest-limits tone from `PLAN.md` §12.

### 3. Colour tokens (replace the `:root` block in `client/src/styles.css`)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F7F6F2` | page background (warm paper) |
| `--surface` | `#FFFFFF` | cards, panels |
| `--surface-alt` | `#EEF1F7` | hover, table stripes, bar track |
| `--text` | `#14213D` | body text (ink navy) |
| `--text-muted` | `#5B6478` | secondary text (4.5:1 on white) |
| `--line` | `#DDE1EA` | hairlines |
| `--line-strong` | `#B9C0D0` | input and panel borders |
| `--primary` | `#1D3A8A` | buttons, active nav, links (indigo "bridge" blue) |
| `--primary-hover` | `#162C6B` | hover |
| `--primary-soft` | `#E6ECFA` | selected rows, soft badges |
| `--accent` | `#F2A20C` | saffron highlight: the keystone, key CTAs on dark, focus accents |
| `--accent-text` | `#9A5B00` | saffron used as *text* on light (passes 4.5:1) |
| `--success` | `#15803D` | Valid, passed, verified |
| `--warning` | `#B45309` | Revoked, needs review |
| `--danger` | `#B42318` | Tampered, errors |
| `--inverse-bg` | `#0F1F4D` | top bar, dark panels |
| `--inverse-text` | `#F4F6FC` | text on dark |
| `--heat-1…5` | `#EEF1F7 → #C7D3F2 → #8FA7E6 → #4D6FCB → #1D3A8A` | cohort heat-map (sequential, one hue) |

Rules:
- Never use saffron as small text on white. Use `--accent-text`, or put saffron on `--inverse-bg`.
- Status must never rely on colour alone: keep the icon + word (Valid / Tampered / Revoked).
- Verify page verdicts: Valid = `--success`, Tampered = `--danger`, Revoked = `--warning`, each with a tinted background and a 1px border.
- Charts (`components/charts.tsx`): categorical series use primary, accent, success, then neutral grey. The radar chart "required" line is a dashed grey, "demonstrated" is solid primary.

### 4. Typography
- Headings and UI: **Plus Jakarta Sans** (600/700/800). Body: **Inter** (400/500/600). Code: **JetBrains Mono** (only for code, hashes and credential IDs).
- Fallbacks must include `'Noto Sans Kannada'` and `'Noto Sans Devanagari'` so ಕನ್ನಡ and हिन्दी render well. Test both.
- Sentence case everywhere. **Remove** `text-transform: uppercase` from `.display`, `.btn`, `.side-nav a`, `.badge` and table headers. Keep a small uppercase eyebrow only on section labels (`.mono` class renamed to `.eyebrow`, 12px, 0.06em tracking, `--text-muted`).
- Scale: 14px body, 12px small, 20 / 28 / 40 px headings, line-height 1.5 body and 1.15 headings. `body.large-text` stays 17px.
- Load only the weights used, with `display=swap`, and keep the initial JS under the 250 KB budget.

### 5. Shape, depth, motion
- Radius: 10px on cards and panels, 8px on buttons and inputs, 999px on badges and the language switch.
- Borders: 1px `--line`. Replace the heavy 1px black `--line-strong` panels with `--line` plus `box-shadow: 0 1px 2px rgba(20,33,61,.06)`.
- Primary button: solid `--primary`, white text, 44px minimum height, no uppercase. Secondary: white with `--line-strong` border. Hover darkens, never inverts.
- Focus ring: `2px solid var(--primary)` with `outline-offset: 2px` (use `--accent` on dark surfaces).
- Motion: 160ms ease on colour and background only. Keep the `prefers-reduced-motion` block.
- Sidebar: white, a 3px `--primary` bar on the active item plus `--primary-soft` fill. Top bar uses `--inverse-bg`.

### 6. Screen by screen
- **Login / landing in-app:** two panes. Left: `--inverse-bg` with the logo, the tagline and three one-line promises (adaptive challenge in English or Kannada, credential that verifies without login, blind recruiter search). Right: a clean white form card.
- **Learner dashboard / roadmap:** week cards with a primary progress bar, milestone chips in `--primary-soft`.
- **Challenge runner:** code area on `#F8F9FC`, a clear two-step indicator (Solve → Explain), a visible untimed-mode toggle.
- **Result ("Why this level"):** level badge (Beginner grey, Working primary-soft, Strong primary solid), evidence list with quoted rubric lines in a `--primary` left-border block.
- **Credential:** a certificate-like card with the logo, pseudonym, skill levels, QR and a small "Issued by Udyog Setu · Ed25519" footer. No college name, as before.
- **Verify (public):** large verdict banner, then the skill summary. This page must look good with no login and on a 360px phone.
- **Recruiter search / candidate:** quiet table, blind-mode toggle as a switch, fit score as a thin bar, shortlist as an icon button with a label.
- **Institution:** heat-map with the sequential blue scale and a legend.
- **Admin / fairness:** disparity ratio with a clear pass line at 0.8, using `--success` and `--danger`.

### 7. Constraints
1. Change only: `client/src/styles.css`, `client/index.html`, `client/public/*.svg`, the manifest in `vite.config.ts`, the brand strings in the three locale files, and inline colours in `charts.tsx` and any component that hard-codes a hex value (search for `#` colours and `style={{`).
2. Keep all class names working. Add new ones rather than renaming, except `.mono` → `.eyebrow` (alias the old name for one release).
3. WCAG 2.2 AA: 4.5:1 text contrast, 3:1 for UI and focus, 44px touch targets, labels on every input.
4. Works at 360px, 768px and 1280px with no horizontal scroll. Test with the 3 languages.
5. Do not add a UI framework or icon font. Inline SVG icons only.
6. Update `theme-color` to `#0F1F4D`.

### 8. Done when
- `npm run build` and `npm run typecheck` pass.
- No remaining "Skill//Emp" or `#0a0a0a` outside the git history.
- Screenshots of Login, Learner dashboard, Result, Credential, Verify (valid and tampered), Recruiter search and Institution at 360px and 1280px, attached to the summary.
- A short list of any hard-coded colours you could not convert and why.

---

## Companion: marketing site
The marketing site lives in `marketing/index.html` (single file, no build step). It uses the same tokens as above, so the app and the site look like one product.
