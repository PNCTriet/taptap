# Off Day v5: core flow (PR 1 of 4)

Source design: Thư's demo-v5 (`dongnnh2112work/planning-tap-tap`, `progress/THU/demo-v5`), used read-only. The style is a white ground, 1.5px black strokes, rounded outlined buttons, a pale-yellow `#fff3a6` accent, Quicksand for titles and Be Vietnam Pro for body text.

Route: `/offday` (bare layout, no app nav). NFC tags should encode `https://<host>/offday?tag=<animalId>`, for example `?tag=capybara`. On this demo the "Scan NFC" button simulates the tap.

| # | v5 page | Status in this PR |
|---|---------|-------------------|
| 1 | Welcome | Done |
| 2 | Choose enclosure (simulated NFC) | Done |
| 3 | First-scan intro ("You have 60s…") | Done |
| 4 | Coach marks a–e (timer, pen, undo, eraser, finish) | Done |
| 5 | Artboard (60s timer bar, last-10s warning, pen / undo / stroke eraser, hint toggle, auto-submit) | Done. Hint only for capybara, meerkat, peafowl, gibbon (see licence note) |
| 6 | Result: ta-da + fact | Done |
| 7 | Result: lion memorial (Mimi) | Done |
| 8 | Sign in to save | Done. Real Supabase Google OAuth, returns to `/offday?step=collection`. "Continue without signing in" keeps drawings on the device |
| 14 | Collection carousel → grid | Done. The fly-into-grid move is a CSS stagger, not a per-tile FLIP |
| 9–12 | Map, animal list, directions, arrival NFC | PR 2 |
| — | Admin map builder + GPS pinning | PR 3 |
| 13, 15, 16 | Wrapped distance, titles, export | PR 4 |

Data is a local typed seed (`src/features/offday/animals.ts`), and progress lives in `localStorage` (`offday:v1`). There's no DB change and no migration. Syncing drawings to the signed-in account needs a migration and waits for approval.

Licence: the demo's hint outlines for 11 animals come from a paid stock pack (Colourbox #46749229) that isn't licensed for public use. Only the 4 in-house icons ship in `public/offday/guides/`, and the other animals have no hint for now.
