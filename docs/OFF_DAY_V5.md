# Off Day v5 ("Summit Your Drawing"): PR 1 of 4, core flow

Source: Thư's demo-v5 (`dongnnh2112work/planning-tap-tap`, `progress/THU/demo-v5`), used read-only. The port draws on `config.js`, `app.js`, `styles.css`, `path-graph.js` (animalSnap) and `assets/map-v3.webp`.

**Core mechanic:** at each of the 15 enclosures, the visitor taps NFC and gets 60 seconds to draw that animal. The drawing then lands on their personal map at that enclosure's cell, with a gentle idle motion. Undrawn cells show as dashed outlines.

**Route:** `/offday` (bare layout, no app nav). NFC tags should encode `https://<host>/offday?tag=<animalId>`. On this demo, "Scan NFC" simulates the tap: the first scan opens Capybara, and later scans open the enclosure picker.

## Shared contract (identical in every Off Day PR)
- `src/data/offday/animals.ts`:
  - `ANIMALS` (15 entries): id, name and short (EN/VI), emoji, `guidePaths`, `cell` {x, y, w, h} in % of map-v3, and `fact` (EN/VI).
  - Exports: `FIRST_ANIMAL`, `TITLES`, `DRAW_SECONDS`, `MEMORIAL_ANIMAL`, `FREE_GUIDE_IDS`, `getAnimal()`.
- `src/lib/offday/state.ts`:
  - Key `taptap_offday_v1`.
  - `OffdayState` = { user, drawings, order, visited, onboarded }.
  - `OffdayDrawing` = { dataUrl, durationSec, autoSubmit, createdAt }.
  - Exports: `loadState`, `saveState`, `addDrawing`, `resetState` (plus the pure helpers `withDrawing` and `parseState`).
- `public/offday/map-v3.webp`: Thư's illustrated map (864×1152). OSM appears only in the credit line.

## Screens in this PR
| # | v5 page | Status |
|---|---------|--------|
| 1 | Welcome | Done |
| 2 | Choose enclosure (simulated NFC) | Done |
| 3 | First-scan intro | Done |
| 4 | Coach marks a–e | Done |
| 5 | Artboard | Done |
| 6 | Result (ta-da + fact) | Done |
| 7 | Lion memorial for Mimi | Done |
| 8 | Sign in to save | Done |
| 9 | Personal map | Minimal |
| 14 | Collection carousel → grid | Done |
| 10–12 | Animal list, directions, arrival | PR 2 |
| — | Admin calibration + pinning | PR 3 |
| 13, 15, 16 | Wrapped route, titles, export | PR 4 |

Screen details:
- **Artboard:** 60s timer bar with a last-10s warning, pen, undo, stroke eraser, hint from guidePaths, and auto-submit. The drawing is saved as a cropped transparent PNG.
- **Lion memorial:** black ground, inverted white strokes, falling flowers, no ta-da.
- **Sign in to save:** real Supabase Google OAuth, returning to `/offday?step=map`. "Continue without signing in" saves `user` = Guest.
- **Personal map (minimal):** map-v3 with drawings on their cells, dashed undrawn pads (seeded outlines from the demo), an x/15 pill, and buttons for Scan NFC and Collection.
- **Collection:** carousel at ~2s per drawing with Skip. The fly-into-grid move is a CSS stagger, not a per-tile FLIP.

Data stays on the device (localStorage). There's no DB change and no migration.

## Licence
The demo's guide paths for 11 animals (`STOCK_GUIDE_IDS`: sutu, huou, voi, tegiac, gau, ho, honghac, casau, hama, ngua, dadieu) come from paid stock (Colourbox #46749229), cleared for internal demos only. Those paths are **not** in the repo or the client JS. The Hint toggle is hidden for them, and empty cells use a dashed outline only.

To turn the hints back on after the licence is bought (or the 11 are redrawn):
1. `node scripts/import-offday-stock-guides.mjs` — writes gitignored `src/data/offday/guides-stock.ts`
2. Set `NEXT_PUBLIC_OFFDAY_STOCK_GUIDES=1` and rebuild

`capybara`, `cong`, `meerkat` and `vuon` were drawn in-house (`FREE_GUIDE_IDS`) and always have a hint.
