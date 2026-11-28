# Off Day naming

Team decision (18/11/2026): the product launches as **Off Day**, free B2C for individual Saigon Zoo (Thảo Cầm Viên) visitors. B2B comes later.

- **UI:** visitor-facing Off Day screens (`/offday`) show the Off Day name.
- **Code and infra stay TAPTAP:** repo `PNCTriet/taptap`, the Vercel project, Supabase project `dfvkhtheqcsjfbfihzrk`, package name, table and function names, storage keys outside Off Day, and existing routes (`/passport`, `/b2b`, `/admin`, CRM). Renaming them costs migrations and redirects for no visitor benefit.
- **New Off Day code** lives under `src/data/offday`, `src/lib/offday`, `src/components/offday` and `src/app/offday`, with local storage key `taptap_offday_v1`.
- **If we rename later:** move `/offday` to `/` and update metadata. Rename the repo and Vercel project last, and only with anh's approval.
