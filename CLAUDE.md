# CLAUDE.md — UVA Historic Fashion Archive

## Project Overview

Next.js 16 / React 19 frontend for the **UVA Historic Clothing Collection**.  
Connects to CollectiveAccess (CA) CMS; falls back to static `data/garments.json` when no CA URL is set.

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| Framework | Next.js 16 (App Router) |
| UI Library | React 19 |
| Styling | Tailwind CSS v4 |
| 3D | Three.js + @react-three/fiber + @react-three/drei v10 |
| Icons | lucide-react |
| Language | TypeScript 5 |

---

## Repository Layout

Note: despite the repo name, the Next.js app lives at the **repo root** —
there is no `uvafashion-frontend/` subfolder. Run `npm run dev` etc.
directly from here.

```
UVA_Collectiveaccess_Frontend/
├── app/                       # App Router pages & API routes
│   ├── layout.tsx             # Root layout — calls hydrateGarmentsFromCA()
│   ├── page.tsx               # Home page
│   ├── collection/            # /collection — paginated garment grid
│   ├── garments/[slug]/       # /garments/:slug — detail page
│   ├── backstage/[id]/        # /backstage/:id — redirects to the garment's record (retired)
│   ├── admin/                 # /admin — AdminDashboard (auth-gated)
│   ├── timeline/               # /timeline
│   ├── favorites/              # /favorites
│   ├── compare/                # /compare
│   ├── exhibitions/            # /exhibitions
│   ├── learn/                  # /learn
│   ├── statistics/             # /statistics
│   ├── search/                 # /search
│   └── api/
│       ├── admin/             # POST /api/admin/auth, POST /api/admin/sync
│       ├── garments/          # Garment API routes
│       └── search/            # Search API routes
├── components/
│   ├── garments/               # GarmentCard, GarmentDetailClient, ImageGallery,
│   │                           #   CollectionPage, TimelineView, GarmentSearch,
│   │                           #   Compare, Favorites, Garment3DViewer
│   ├── layout/                 # SiteHeader, SiteFooter, Breadcrumbs,
│   │                           #   SearchBar, PWA, Accessibility
│   ├── museum/                  # MuseumHall (the 3D hall / homepage) and its parts
│   ├── admin/                   # AdminAuthGate
│   └── ui/                      # Shared primitives (Button, etc.)
├── lib/
│   ├── collectiveAccess.ts     # Singleton CollectiveAccessClient (5-min result cache), syncGarmentsFromCA()
│   ├── garments.ts             # getAllGarments(), hydrateGarmentsFromCA(), snapshot read/write
│   ├── catalog.ts              # buildCatalog(), display rule (hasMedia), email check
│   ├── adminAuth.ts            # HMAC-signed admin sessions, rate limiting
│   ├── advancedSearch.ts       # Boolean/field search logic
│   ├── analytics.ts            # Analytics tracking
│   ├── annotations.ts          # Garment annotations
│   ├── colorUtils.ts           # Color helpers
│   ├── export.ts               # JSON/CSV/PDF export
│   ├── filterPresets.ts        # Saved filter presets
│   ├── garmentFilters.ts       # Filter logic
│   ├── imagePlaceholder.ts     # Placeholder image util
│   ├── pwa.ts                  # PWA helpers
│   ├── relatedGarments.ts      # Similarity-scoring algorithm
│   ├── savedSearches.ts        # Saved searches (localStorage)
│   └── statistics.ts           # Collection statistics
├── proxy.ts                    # CSP + security headers, per-request nonce
├── types/
│   └── garment.ts              # Garment interface, Era, GarmentType, helper fns
├── data/
│   ├── garments.json           # Static fallback garment data
│   ├── sampleGarments.ts
│   ├── exhibitions.ts
│   ├── shows.ts
│   └── educationalContent.ts
├── hooks/
│   ├── useFavorites.ts
│   └── useKeyboardShortcuts.ts
└── public/                     # Static assets, 3D models
```

---

## Data Flow

1. **Static fallback**: `lib/garments.ts` → `getAllGarments()` returns static `garments.json` when neither CA nor the published catalog is in use, or while no catalog has been built yet.
1a. **Published catalog** (production route, 2026-12-13): `data/catalog.json` is committed and read with `fs` (shipped via `outputFileTracingIncludes` in `next.config.ts`). Built inside the tailnet with `CA_PUBLIC_MEDIA_URL=https://ca.uvahcc.org npm run build-catalog -- --publish`, which rewrites photo links from `CA_BASE_URL` to that public origin and refuses to write if a link still names the private host, a storage/donor/email key appears, or text looks like an email (`prepareForPublishing()`). The site reads it only when `USE_PUBLISHED_CATALOG=1`, so Vercel needs no CA password. Order in `getAllGarments()`: live CA snapshot (when CA is configured), then the published catalog, then static data. CA holds no 3D scans, so `addScannedGarments()` adds them from `data/garments.json` by accession number: a matching catalog garment gets the scan's model and runway fields (CA record, photos and zoom stay), and scans not in the catalog stay as their own garments (2026-12-13: 13 merged, 17 kept, 1,317 garments, 30 on the runway).
2. **Catalog snapshot**: `data/ca-garments-cache.json` (gitignored, machine-local) holds every garment the site shows. `npm run build-catalog` writes it (`scripts/build-catalog.ts`, reads `.env.local`; `-- --dry-run` reports counts only); so does `POST /api/admin/sync`. Both go through `buildCatalog()` in `lib/catalog.ts`, which makes one CA request per record plus one per public record for photos, so it takes minutes with the full collection (~2,600 records) and never runs inside a page request.
3. **Hydration**: `hydrateGarmentsFromCA()` (called from `app/layout.tsx` and several pages) only loads the snapshot into memory. With no snapshot it starts a background build and returns at once; pages show the static data until the build finishes and saves. A failed build backs off for 5 minutes.
4. **Display rule** (archive decision, 2026-12-12): a garment appears only when it is public (CA access = 1 and `public_display` not "no", see below) **and** has a photo or a 3D model (`hasMedia()` in `lib/catalog.ts`). The rule is applied when building and again when loading a snapshot.
5. **Safety checks on build**: a catalog is not saved if it is empty or if any field looks like an email address (`findEmailLikeValues()`), so a bad run keeps the last good snapshot. Donor names live in CA entities, which the catalog never requests.
6. **Photo order**: `orderRepresentations()` sorts a record's photos primary first, then by CA rank, then by id. CA returns them keyed by id, which is upload order.
7. **Public filter** (2026-12-13): a CA object is synced when its intrinsic `access` is 1 ("accessible to public", requested as the `access` bundle) and its Web Display Settings `public_display` is not an explicit "no" — see `CollectiveAccessClient.isPublic()`. `public_display` alone can no longer make a record public. Fail-closed: no access value means not public. Storage location is never requested (`DETAIL_BUNDLES`).

### Deep zoom

- The garment gallery (`ImageGallery`) shows each photo in `DeepZoomViewer` (OpenSeadragon 6, loaded only when the gallery opens; canvas drawer, so photos from another host need no CORS).
- With `CA_ZOOM_URL_TEMPLATE` set (e.g. `https://media.example.org/zoom/{representation_id}.dzi`), each photo gets a Deep Zoom descriptor URL in `Garment.zoomImages` (aligned with `images`; `null` where none). The viewer fetches only the tiles on screen. A missing descriptor falls back to opening the full photo (`images[i]`, CA's original), which also works but downloads the whole file.
- `proxy.ts` adds the template's origin to the CSP `connect-src` (`lib/zoomOrigin.ts`), since OpenSeadragon reads the `.dzi` with XHR; that host must send `Access-Control-Allow-Origin` on the `.dzi`. Tiles are plain images (`img-src`).
- Tiles exist for every public photo (2026-12-13): made on the CA host with `vips dzsave` (layout `dz`, tile size 510, overlap 1, JPEG quality 82) by the `ca-host` repo's `tiles/` job, stored on the NAS and served at `https://ca.uvahcc.org/zoom/{representation_id}.dzi`. `ca-host`'s `bin/publish-catalog` makes any missing ones before publishing.

### CollectiveAccess Authentication Flow

The CA client uses a **cookie + Basic Auth** flow to retrieve a session token:
- Sends Basic Auth credentials to CA login endpoint
- Stores the session cookie
- Uses that cookie for subsequent API requests

---

## Garment Type

```ts
interface Garment {
  id: string
  slug: string
  label: string
  decade?: number
  date?: string
  yearApprox?: number
  era: Era                          // 'pre-1920' | '1920-1950' | '1950-1980' | '1980+'
  work_type?: string
  type: GarmentType                 // 'dress' | 'coat' | 'jacket' | 'suit' | 'accessory' | 'other'
  colors: string[]
  materials: string[]                // normalized via normalizeMaterials() at the data layer
  images: string[]
  imageUrl?: string
  thumbnailUrl?: string
  model3d_url?: string
  modelUrl?: string
  // Editorial fields
  editorial_title?: string
  editorial_subtitle?: string
  aesthetic_description?: string
  story?: string
  inspiration?: string
  context?: string
  tagline?: string
  curatorNote?: string
  // Provenance
  accessionNumber?: string
  collection?: string
  provenance?: string
  dimensions?: string
  relatedIds?: string[]
}
```

---

## Key Pages & Features

### `/` — Home Page
- The homepage is the museum's entrance: a walkable 3D hall (`components/museum/MuseumHall.tsx`) with a welcome panel that lifts away once the visitor enters or walks 1 m
- One continuous runway: a **New Acquisitions** stage first (undated flagships — no era, no date — stand here until research dates them), then four era wings (Pre-1920 → 1980+), stepping up a level per segment
- Era wings with nothing to show yet are 3 m "Coming soon" stubs
- Crowded wings (≥ `TABLEAU_MIN_FLAGSHIPS` = 7 flagships) stand in **tableau rows** instead of single file (`placeTableau()` / `decadeGroups()` in `lib/hallLayout.ts`): grouped by decade (thin decades merge until a group fills a row of 3; undated last), three abreast on tiers that step back and up toward the far wall, each tier offset along the hall so none hides another from the aisle. Each group gets a smaller hanging decade banner (`HangingBanner` in `SegmentBanner.tsx`). A tableau wing's photo lightboxes all hang on the aisle wall, since the tiers would block the far wall. Pre-1920 went from 84 m to ~30 m this way
- Lobby directory: a curve of lit arches to the visitor's left, one per segment in walking order (`directoryArches()` in `lib/hallLayout.ts`). Each shows its segment's first flagship against a scrim in the segment's light colour; clicking one washes the screen in that colour, moves the camera while covered, and lands the visitor just inside the segment. Empty wings are roped off. A "← Directory" button returns to the lobby. The start pose is turned left (`START_YAW`) so the arches and the runway are both in view
- Flagships (CA `featured_on_runway` = yes + a loadable 3D file) stand frozen on the runway; click to orbit and zoom in place
- Photo-only garments hang as lightboxes on the walls, loading as the visitor approaches
- Lighting: a dark room, a light pool under every flagship, and a fill light, light color and hanging banner per segment (`lib/hallLighting.ts` palettes). A fixed pool of real spotlights follows the nearest garments, so lighting cost doesn't grow with the collection
- Quality tier, decided once on mount: phones, viewports under 768 px or ≤ 4 CPU cores get 2 spotlights, no proximity detail files, DPR ≤ 1.25 and a matte runway; everything else gets 4 spotlights, 2 proximity detail files, DPR ≤ 1.75 and glossy reflections
- Proximity detail (2026-12-18): the runway shows each scan's `web_preview` copy (2048 px texture); the `detailModels` flagships nearest the visitor, within 4 m (kept until 5 m), swap in their `full_detail` file (4096 px, ~5x the triangles) without a click (`lib/detailBudget.ts`, `useDetailBudget`, checked twice a second, only after the loading screen). All 29 detail files at once would take ~2.6 GB of graphics memory, the amount that crashed integrated-graphics laptops, so detail files are reference-counted and freed (`components/museum/modelRelease.ts`: `useGLTF.clear` + dispose) 8 s after their last user, or at once when more than 2 are waiting. Measured on a brisk walk: at most 3 detail textures in memory at a time, every one freed again. The record-page viewer counts as a user too, so a client-side navigation can't free a file it's showing
- Arrival shot: the first homepage visit of a browser session cranes the camera down from the back of the lobby (~4 s; `sessionStorage` key `hall-arrival-seen`). Any pointer, key, wheel or touch input skips it to the same end pose
- Loading screen: covers the hall with an "n of N garments" bar until every runway preview has loaded (or failed), then waits two frames for texture upload. Arrival shot, walking and the welcome panel wait for it; after 15 s it offers "Enter now". `MuseumHallLoader` `preload()`s the preview GLBs as soon as WebGL is confirmed, so they download alongside the Three.js chunk (crossOrigin `anonymous` matches three's fetch, so there is no double download)
- Model URLs carry a content hash, `/models/x.glb?v=<12 hex>` (`lib/modelVersions.ts`, applied in `getAllGarments()` to every source), from the committed `data/model-versions.json`. `npm run model-versions` rewrites it; `correct-model-color` and `optimize-models` run it themselves, and `lib/modelVersions.test.ts` fails if a GLB and its hash disagree. Versioned URLs are served `max-age=31536000, immutable`; a bare `/models/*` URL keeps 1 day + 7 days `stale-while-revalidate` (`next.config.ts`). Before this (2026-12-18), a corrected scan kept its old colours in browsers that had cached it
- Drag to look, click the floor to walk, WASD/arrows to move
- No WebGL, or `prefers-reduced-motion`, redirects to `/collection`
- `/runway` and `/hall` redirect to `/` (`next.config.ts`); `/backstage/:id` redirects to the garment's record
- Featured exhibitions section

### `/collection` — Collection Page
- Pagination: 36 garments/page
- Sort: relevance / date (asc/desc) / name (asc/desc) / era
- Filters: era, garment type, color, material, decade, work_type, date range
- Active filter chip strip (clear individual or all)
- Grid / List view toggle
- Multi-select, favorites, compare
- Export: JSON / CSV / PDF
- Advanced search (boolean/field)
- Saved searches & filter presets
- Analytics tracking

### `/garments/[slug]` — Garment Detail
- Magazine-style hero section (editorial typography)
- Image gallery: full-screen deep zoom (OpenSeadragon; wheel, drag, pinch, double-tap, + / -) to the camera's full resolution, arrows/thumbnails/keyboard to move between photos
- Share button: native Web Share API (mobile) or clipboard copy (desktop)
- Related garments (similarity algorithm: era 30%, type 25%, color 20%, material 15%, decade 10%)

### `/timeline`
- Visual timeline grouped by era and decade
- Color-coded era sections, clickable garment cards

### `/admin`
- Behind `AdminAuthGate`: password submitted to `POST /api/admin/auth`, which
  returns an HMAC-signed, `HttpOnly`/`SameSite=Strict` session cookie
  (`lib/adminAuth.ts`) scoped to `/api/admin`. Rate-limited (10 attempts /
  15 min / IP). The `/admin` page shell itself is publicly reachable (no
  sensitive data is server-rendered into it) — actual protection is on the
  `/api/admin/*` routes it calls.
- Sync CA data, export analytics, view collection stats

---

## 3D Components

| Component | Description |
|-----------|-------------|
| `MuseumHall` | The walkable hall: scene, overlays, inspect/lightbox/arrival state. Layout comes from `lib/museum.ts` (acquisitions, wings, flagship rule) and `lib/hallLayout.ts` (positions, segments); lighting data from `lib/hallLighting.ts` (palettes, light budget, quality tier) |
| `HallArchitecture` | Floor, walls, ceiling spot grid, stepped runway, room lights, per-segment fill light and banner |
| `SegmentBanner` | Hanging numeral/title over each segment's start, drawn once to a `CanvasTexture` in the site fonts (drei `Text` would fetch a CDN font) |
| `LightPool` | Additive light pool on the runway under each flagship; the only per-garment lighting cost |
| `SpotlightPool` / `useLightBudget` | A fixed number of always-mounted spotlights, re-assigned every 200 ms to the nearest flagships with a short cross-fade |
| `FlagshipGarment` | A fitted GLB on the runway; swaps in the `full_detail` file while inspected or among the nearest (`nearby`), shown from its first frame so the swap doesn't blink |
| `DirectoryArch` | One lobby-directory arch: frame, tinted scrim, preview scan (shares the runway file via `useGLTF`'s cache), banner. `DirectoryLight` is one fixed spotlight at the arc's center (every arch is equidistant from it), so lighting the directory costs one light regardless of arch count. Its rim line has raycasting off — three.js gives lines a 1 m hit tolerance, which stole clicks from neighbouring arches |
| `Lightbox` | Backlit wall panel; photo loads by distance (needs CORS on the photo host) |
| `HallControls` / `InspectControls` | Walking, and the fly-in / orbit / fly-back inspection |
| `ArrivalShot` | The first-visit camera crane-down (`lib/arrivalShot.ts` path); disables `HallControls` while it runs |
| `Garment3DViewer` | Single garment GLTF viewer |

**Scan colour** (2026-12-18): scans came out with a warm cast, with white fabric reading beige (texture whites around RGB 240/200/150 against 225/218/209 in the CA photo). Two fixes: both canvases use `NeutralToneMapping` (`lib/renderSettings.ts`), not R3F's default ACES, which skews warm colours yellow; and `scripts/correct-model-color.ts` rewrites a scan's base-colour texture with a linear per-channel gain that maps a sampled scan white (`from`) to the same fabric in its CA photo (`to`), keeping brightness. Corrections live in `scripts/model-color.json`. Each corrected GLB records its correction in `asset.extras.colorCorrection` and is skipped on later runs (restore from git to redo). The texture is re-encoded at JPEG quality 90 (originals are ~80/75); geometry bytes are untouched (`lib/glb.ts` shifts the meshopt offsets). Corrected (2026-12-18): 22 of 30 scans, 9 against CA photos and 13 against RAW scanning-session photos (backdrop made neutral, or the camera's white balance where the backdrop was in other light or was dark cloth). Sample `to` inside the garment, never the backdrop or dress form, and the same fabric on both sides; on glossy silk use the fabric's median rather than its brightest pixels, since sheen reflects the light and reads near-neutral (rb-2025-528 went grey-green that way). Left alone: 8 (already neutral, no usable sample, metallic, near-black, or no trustworthy neutral). Per-scan status, current texture whites and the steps for adding one are in `docs/scan-color-status.md`. The record page's default "photo" look is unlit and not tone-mapped, so there the texture fix is the whole fix.

---

## Environment Variables

| Variable | Side | Purpose |
|----------|------|---------|
| `CA_BASE_URL` | Server | CollectiveAccess base URL |
| `CA_USERNAME` | Server | CA login username |
| `CA_PASSWORD` | Server | CA login password |
| `CA_API_KEY` | Server | CA API key |
| `CA_ZOOM_URL_TEMPLATE` | Server | Deep-zoom descriptor URL per photo, with `{representation_id}`; unset = no tiles, the viewer opens the full photo |
| `CA_SKIP_PUBLIC_DISPLAY_FILTER` | Server | Debug-only escape hatch (`"true"`) to bypass the `public_display` filter while verifying the CA bundle name — never set in production |
| `USE_PUBLISHED_CATALOG` | Server | `"1"` makes the site read the committed `data/catalog.json` (set in Vercel at go-live, once photos are served publicly) |
| `CA_PUBLIC_MEDIA_URL` | Build script | Public origin photo links are rewritten to by `build-catalog --publish` (planned: `https://ca.uvahcc.org`) |
| `ADMIN_PASSWORD` | Server | Admin dashboard password. **Required in production** — the app refuses to start without it rather than falling back to the dev default |
| `NEXT_PUBLIC_CA_BASE_URL` | Client | Public CA base URL (non-secret only) |

> **Never** use `NEXT_PUBLIC_` for `CA_USERNAME`, `CA_PASSWORD`, or `CA_API_KEY` — those values get bundled into client JS.

---

## Auth & Security

- **Admin auth**: `POST /api/admin/auth` verifies the password (timing-safe
  compare) against `ADMIN_PASSWORD` and issues an HMAC-signed session
  cookie; `verifyAdminSession()` gates `/api/admin/sync` and the session
  check itself. Rate-limited per-IP (in-memory, resets on restart —
  acceptable for a single-admin tool per the code comment in
  `lib/adminAuth.ts`).
- **`ADMIN_PASSWORD` in production**: `lib/adminAuth.ts` resolves the password lazily (per call) and refuses to fall back to the default when `NODE_ENV=production`. The check deliberately is *not* at module load: `next build` evaluates every route module while collecting page data, so a module-level throw broke production builds in any environment that only injects `ADMIN_PASSWORD` at run time. Local dev still gets the default for convenience.
- **CA credentials**: Server-only `CA_*` env vars. `NEXT_PUBLIC_CA_*` fallbacks exist but expose secrets — avoid in production.
- **Security headers + CSP**: implemented in `proxy.ts` on every request — strict nonce-based `Content-Security-Policy` (`strict-dynamic`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
  - The nonce is per-request, so every route renders dynamically: `app/layout.tsx` reads `x-nonce` via `headers()`, which is what makes Next.js stamp the nonce onto its inline scripts. Prerendering a page would bake in 7–8 nonce-less inline scripts, and browsers ignore `'self'` when `strict-dynamic` is present, so they'd all be blocked. Making routes static requires HTML-rewriting the nonce in `proxy.ts` instead — a deliberate tradeoff, not an oversight.
- **Public filtering**: `CollectiveAccessClient.isPublic()` restricts synced garments to CA records with access = 1 and no `public_display` = no (see Data Flow) — mid-cataloguing/unpublished records are no longer served through `/api/garments`, `/api/search`, or any page.
- `robots.txt` disallows `/admin`.
- `poweredByHeader: false` in Next.js config.
- Export/print paths use `escapeHtml` to prevent XSS.
- Favorites, saved searches, analytics stored in `localStorage` only (no server persistence).

### Recommended (not yet implemented)
- Network-level restriction of `/admin` and `/api/admin/*` to VPN/internal (defense-in-depth beyond the session auth above)
- Persisting the login rate limiter outside process memory if this ever moves to a multi-instance/serverless-per-request deployment (currently fine for a single long-running Node process)

---

## Known Issues

| Issue | Location | Notes |
|-------|----------|-------|
| Catalog build is one request per record | `lib/catalog.ts`, `lib/collectiveAccess.ts` | CA's `/find` ignored `bundles` on the old install, so every record is read with `/item`, plus a second `/item` for photos. Fine offline (minutes); check whether the new Providence honours `/find` bundles, and whether one `/item` can return both, before relying on admin sync for the full collection |
| ~~`public_display` bundle name unverified~~ | `lib/collectiveAccess.ts` (`isPublic()`) | Resolved 2026-12-13: the rule now keys on CA's `access`; `public_display` is only a "no" override. Old note: guessed as `ca_objects.web_display_settings` by naming-convention analogy to `ca_objects.web_narrative` — confirm against the real profile; a startup warning fires if the filter hides every synced object |
| Login rate limiter is in-memory | `lib/adminAuth.ts` | Resets on process restart — fine for the current single-process deployment, revisit if this ever runs multi-instance |

---

## Development

```bash
npm run dev      # http://localhost:3000
npm run build
npm run start
npm run lint
npm run optimize-models   # meshopt-compress new GLBs in public/models (textures untouched)
npm run build-catalog     # write data/ca-garments-cache.json from CA (needs CA_* env)
npm run correct-model-color -- --preview <name>   # white-balance a scan's texture: preview only
npm run correct-model-color -- <name>             # apply (entries in scripts/model-color.json)
npm run model-versions    # rehash public/models into data/model-versions.json after changing a GLB (-- --check to verify)
CA_PUBLIC_MEDIA_URL=https://ca.uvahcc.org npm run build-catalog -- --publish   # write the committed data/catalog.json
```

---

## CollectiveAccess Integration Notes

- The CA integration from the former `demo/ca-integration` branch is on `main`; that branch was deleted on 2026-12-13. Production no longer calls CA at all: it reads the published catalog (Data Flow 1a).
- The CA client (`lib/collectiveAccess.ts`) was updated to use a **cookie + Basic Auth** token retrieval flow after the original API key approach failed.
- `hydrateGarmentsFromCA()` now skips image fetching during hydration (added logging for debugging).
- The collection page data flow was fixed to correctly source from the CA cache when available.
- **Removed `app/api/admin/ca-test/route.ts`**: a development-only debug endpoint for inspecting the raw CA login/auth flow. It accepted the admin password as a `?password=` query param (bypassing rate limiting and leaking into logs/history), and several `?debug=` branches echoed the live CA `authToken`/session cookie back in the response. It wasn't linked from any UI. If similar debugging is needed again, gate it behind `NODE_ENV !== 'production'` and never accept secrets via query string.
- **Added `public_display` filtering** (`CollectiveAccessClient.isPublic()`): the CA profile's Web Display Settings container was already designed to gate unpublished/mid-cataloguing records from the public site, but the frontend never actually read it — every object CA returned was served regardless of status. Fixed by filtering on `public_display` before caching, fail-closed. See the Known Issues entry above re: verifying the bundle name against the live install.
