# UVA Historic Clothing Collection: website

The public website for the University of Virginia's Historic Fashion Archive,
live at [uvahcc.org](https://www.uvahcc.org). Visitors walk a 3D museum hall
with scanned garments on a runway, browse about 1,300 catalogued garments,
and zoom into their photographs at full resolution.

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Three.js with
React Three Fiber, OpenSeadragon. Hosted on Vercel.

**Maintaining the Archive's system?** Start with the handover handbook in the
Archive's private `ca-host` repository (`handbook/`); chapter 14 covers this
site. [`CLAUDE.md`](CLAUDE.md) is the detailed reference for every component
and setting.

## Where the data comes from

The site never calls the catalogue live. It reads files committed here:

| File | What |
|---|---|
| `data/catalog.json` | Every public garment, built from CollectiveAccess inside the Archive's private network and published by `ca-host`'s `bin/publish-catalog` |
| `data/garments.json` | The 3D-scanned garments, joined to the catalog by accession number |
| `data/related.json`, `data/collection-weave.json` | Precomputed by the [`hfa-ml`](https://github.com/mattkoom11/hfa-ml) repository |

Photos and zoom tiles load from `ca.uvahcc.org`. No donor details, storage
locations or private records are ever in this repository: publishing refuses
to write a catalog that contains them.

## Running it

Needs Node.js 24.

```sh
npm ci
npm run dev                           # http://localhost:3000, demo data
USE_PUBLISHED_CATALOG=1 npm run dev   # the real published catalog
npm run lint && npm test              # what CI runs, plus a production build
```

If `.env.local` holds a CollectiveAccess login (publishing machines do), it
takes priority over the published catalog. To see exactly what production
shows, leave `CA_BASE_URL`, `CA_USERNAME` and `CA_PASSWORD` blank for the run.

## Changing it

Every push to `main` deploys to production. Work on a branch, check its
Vercel preview, then merge. For changes to the 3D hall, test cold loads in a
private window several times: the hall's performance rules (texture sizes,
one model revealed per frame, distance loading) are explained in `CLAUDE.md`
and the handbook, and each was learned from a crash.

| Script | Does |
|---|---|
| `scripts/optimize-models.sh` | Compresses 3D models for the web |
| `scripts/render-thumbnails.sh` | Renders collection-card images of scanned garments (needs Blender and `garment-capture-pipeline`) |
| `npm run build-catalog` | Builds the catalog from CollectiveAccess (inside the private network only) |
