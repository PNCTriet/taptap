# Off Day Pilot 01 — links and measurement

Sunday 03/01/2027, Saigon Zoo. Admin: `/admin/pilot` (platform admin Google sign-in, same gate as `/admin`).

## Player links

Open once on the assigned phone. Codes and groups are case-insensitive.

```
https://<APP>/?p=P01&g=A
https://<APP>/?p=P06&g=B
```

The server sets a long-lived httpOnly `tt_guest` cookie bound to that player. Later visits on the same phone do not need `p` or `g`.

Suggested split: P01–P05 group A, P06–P10 group B, half iPhone half Android.

## Station links (NFC vs QR)

Write these URLs onto the tags and printed QR codes. `src` is how the log tells NFC from QR.

```
NFC:  https://<APP>/?tag=voi&src=nfc
QR:   https://<APP>/?tag=voi&src=qr
```

Replace `voi` with the enclosure id (`huou`, `voi`, `ngua`, …). Existing links `/?tag=voi` still open the camera; those visits are logged as `src=unknown`.

A station URL with `tag` and no `src` still works after the cookie is set.

## What is logged

Per player code + group + device summary (never email or phone): station entry NFC/QR and page load time, camera success/failure, filter, retakes, distinct stations completed, time at station, map open, NFC location photo open, Wrap open/load/download, client errors.

Not on `main`, so nothing is logged for them:

- Intro video / skip (removed; e2e asserts there is no intro)
- Off Day rooms / room join (B2B rooms are a different product)
- Per-station “save filter photo” control (the result screen has Retake / Continue only). Wrap download is logged.

Full route = 3 distinct stations completed (short route is 3–5).

## Migration

Apply `supabase/migrations/20261230160000_offday_pilot01.sql` on the TAPTAP Supabase project. The app needs `SUPABASE_SERVICE_ROLE_KEY` on the server.
