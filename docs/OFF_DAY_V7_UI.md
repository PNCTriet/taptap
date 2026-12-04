# Off Day UI: WIREFRAME v2 (Thư's demo 7, round 2)

Source, used read-only: `dongnnh2112work/off-day-planning`, `progress/THU/demo-v7/` (pinned commit `cf813deb`), screenshots in `progress/THU/screenshots-v7/`, notes in `progress/THU.md`. Figma: OFFDAY-DEMO-UXUI › WIREFRAME v2 (node 211-71).

Only the UI changed. State (`taptap_offday_v1`), story beats, Google sign-in, NFC tag links, the path graph, GPS and admin calibration work as before.

## How the layout works
- `src/components/offday/v2.tsx` → `V2Stage`: every screen is laid out at its Figma position in a 402×874 frame. The visible part (y 48..874) is scaled uniformly to the screen and centred, like the demo's `fit-mode`. Nothing re-flows. On a desktop browser the stage is at most 520px wide.
- The map bleeds to the stage edges (`stageBox`). Everything else uses frame coordinates.
- Thư's exported vectors live in `public/offday/v2/` (cards, frames, pills, Material Symbols icons; Apache-2.0). The logo draft is `public/offday/v2/logo.png`. Her 18 confetti pieces are in `src/data/offday/confetti.ts`.
- Font: Quicksand Bold. Ink: `#1d1b20`.

## Screens
| Screen | File |
|---|---|
| Scan / choose enclosure / sign in | `src/components/offday/offday-app.tsx` |
| First-scan card + coach (6 cards) + draw board | `src/components/offday/artboard.tsx` |
| Showcase | `src/components/offday/result-screen.tsx` |
| Map, Thư viện, Map 2 (directions), arrival, confirm | `src/components/offday/personal-map.tsx` |
| Recap map, collection carousel, badge | `src/features/offday/wrapped/*-screen.tsx` |
| Download card + JPEG/video export | `src/features/offday/wrapped/download.tsx`, `paint.ts` |

The story posters (`story-screen.tsx`) are kept between screens as before. They are not part of WIREFRAME v2.

## Round 2 fixes (Thư)
1. Brush 12px at the 361px board (`BRUSH_PX`, `BOARD_W`). The hint bulb uses the filled v2 bulb at 100%. The hint is Thư's doodle at 15%.
2. Map: white room under the map, so its bottom edge can be dragged above "Gần bạn nhất" and the finish button. The top starts right under the logo.
3. Showcase: the drawing is 20% larger (262px box).
4. Recap map: map and route are clipped inside the v2 frame (rounded, with a margin). The view always fits the whole route.
5. Download card: title and both choices centred, as in v2.
6. Downloads redrawn to v2: logo 92×42, 24px titles, stats box and recap frame, `#1d1b20` text. No "offday" footer and no lilac boxes. Photo = JPEG, video = MP4 where Chrome can record it (WebM otherwise).
7. Badge: Phát lại at (129,786) and Tải xuống at (225,786). v2 has no Continue here.

## Differences from the demo
- The map is still `map-v3.webp` (864×1152). Enclosure positions, the path graph and admin calibration are tied to it. Demo 7's new map and re-traced graph would be a separate data change.
- The collection screen on the map is gone; Thư viện (library) replaces it, as in v2. The recap carousel shows the collection.
- Kept from the earlier build, outside the wireframe: the EN/VI switch (top right), the photo button on the board, and "Continue without signing in".
- Enter on a keyboard = simulated NFC on the map (as in the demo).
