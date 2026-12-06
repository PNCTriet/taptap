# Off Day UI: WIREFRAME v2 (Thư's demo 7, round 2)

Source, used read-only: `dongnnh2112work/off-day-planning`, `progress/THU/demo-v7/` (pinned commit `cf813deb`), screenshots in `progress/THU/screenshots-v7/`, notes in `progress/THU.md`. Figma: OFFDAY-DEMO-UXUI › WIREFRAME v2 (node 211-71).

The UI follows demo 7 in full, including Thư's v7 map. State (`taptap_offday_v1`), Google sign-in, NFC tag links (`?tag=<id>`), GPS and admin calibration still work; their map coordinates are now on the v7 map.

## How the layout works
- `src/components/offday/v2.tsx` → `V2Stage`: every screen is laid out at its Figma position in a 402×874 frame. The visible part (y 48..874) is scaled uniformly to the screen and centred, like the demo's `fit-mode`. Nothing re-flows. On a desktop browser the stage is at most 520px wide.
- The map bleeds to the stage edges (`stageBox`). Everything else uses frame coordinates.
- Thư's exported vectors live in `public/offday/v2/` (cards, frames, pills, Material Symbols icons; Apache-2.0). The logo draft is `public/offday/v2/logo.png`. Her 18 confetti pieces are in `src/data/offday/confetti.ts`.
- Font: Quicksand Bold. Ink: `#1d1b20`.

## Screens
| Screen | File |
|---|---|
| Flow + Google sign-in | `src/components/offday/offday-app.tsx` |
| First-scan card + coach (6 cards) + draw board | `src/components/offday/artboard.tsx` |
| Showcase | `src/components/offday/result-screen.tsx` |
| Map, Thư viện, Map 2 (directions), arrival, confirm | `src/components/offday/personal-map.tsx` |
| Recap map, collection carousel, badge | `src/features/offday/wrapped/*-screen.tsx` |
| Download card + JPEG/video export | `src/features/offday/wrapped/download.tsx`, `paint.ts` |

## Round 2 fixes (Thư)
1. Brush 12px at the 361px board (`BRUSH_PX`, `BOARD_W`). The hint bulb uses the filled v2 bulb at 100%. The hint is Thư's doodle at 15%.
2. Map: white room under the map, so its bottom edge can be dragged above "Gần bạn nhất" and the finish button. The top starts right under the logo.
3. Showcase: the drawing is 20% larger (262px box).
4. Recap map: map and route are clipped inside the v2 frame (rounded, with a margin). The view always fits the whole route.
5. Download card: title and both choices centred, as in v2.
6. Downloads redrawn to v2: logo 92×42, 24px titles, stats box and recap frame, `#1d1b20` text. No "offday" footer and no lilac boxes. Photo = JPEG, video = MP4 where Chrome can record it (WebM otherwise).
7. Badge: Phát lại at (129,786) and Tải xuống at (225,786). v2 has no Continue here.

## Map v7
- `public/offday/map-v7.png`: Thư's line-art map without animals, cropped to the drawing (1715×1085).
- `src/data/offday/path-graph.ts`: the walking graph re-traced on that map (337 nodes, edges in metres) and each enclosure's slot (`animalSnap.box`). Demo ids are renamed to the repo's NFC ids: `huoucaoco → huou`, `huou → nai`, `nguavan → ngua`, `vuon → vuontrang`.
- `src/data/offday/animals.ts`: `cell` = centre and size of each enclosure's slot on the v7 map.
- `src/data/offday/map-profile.ts`: top/bottom of the drawn art per column; the map's pan limits follow it (demo `applyMv`).
- Admin calibration: `mapImage` is now `map-v7.png`. A document saved on the old map no longer parses; the admin page starts a new one ("The saved map could not be read") and the visitor map runs without calibration until pins and GPS anchors are set again on the v7 map.

## Flow (as in demo 7)
`/offday` opens straight on the first scan: coach (6 cards) → draw the giraffe → showcase → "Đăng nhập với Google" (first time) → map → tap an enclosure or "Gần bạn nhất" → Map 2 → Dẫn đường → Đã đến nơi → tap the pill (or Enter) to scan NFC → draw … → Hoàn thành hành trình → confirm → recap map → collection → badge.
- Vietnamese only. `?tag=<id>` opens that enclosure's board; `?reset` clears this device.
- Without Supabase (preview builds) the Google button continues locally, like the demo's simulated sign-in.
- Removed: the Midnight Zoo story posters, the EN/VI switch, the photo button on the board, "Continue without signing in", the scan / choose-enclosure screens.

## Họp 4/12 additions (Dec 6)
- **Routes**: Off Day is the main domain's home. `/` = app (was `/offday`), `/wrapped` = recap, `/admin` = admin (Off Day map at `/admin/map`). `/offday` and `/offday/wrapped` redirect, keeping the query, so printed NFC tags (`/offday?tag=voi`) still work. The old TAPTAP gateway landing moved to `/taptap`.
- **Motion intro + visual story**: every open plays the OFF DAY logo intro (`components/offday/intro.tsx`, tap to skip). The first visit then shows the four Midnight Zoo story posters (`public/offday/story/01–04`), stored as seen in `taptap_offday_story_v1`. `?reset` shows them again.
- **Profile**: map → round button top right. Name, Google avatar, drawn/distance/time, the 12 animals, back to map, recap, sign out.
- **Board zoom**: pinch with two fingers (wheel on desktop), up to 4×; one finger keeps drawing; "Thu nhỏ" resets.
- **GPS track (Strava-style)**: `lib/offday/track.ts` + `use-track.ts` record every good fix from the first map visit (`taptap_offday_track_v1`), filter noise, keep the screen awake. The map draws the walked trail; the recap uses the real route, distance and time, plus pace and steps. A web page gets no GPS while the phone is locked, so long gaps are not counted as moving time.
- **Shared admin map**: `/admin/map` publishes to Supabase Storage (public bucket `offday`, created on first save; needs `SUPABASE_SERVICE_ROLE_KEY`) via `PUT /api/offday/map`; visitors read `GET /api/offday/map`. No SQL migration.
- **Field work** on `/admin/map`: "Ra thực địa" live GPS, "Chuồng gần nhất", per-enclosure GPS capture, NFC spot photo (camera, resized to 1600 px, `POST /api/offday/photo`) and note, coordinate table + CSV. Enclosures with GPS also calibrate the map (three spread-out ones are enough). Visitors see the photo while heading to that enclosure, and arrive when within 18 m of its surveyed point.
