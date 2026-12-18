# Scan colour status

Most 3D scans came out of the scanner with a warm cast: white fabric reads
beige or yellow in the texture. Each scan is corrected by
`scripts/correct-model-color.ts` from a pair of samples in
`scripts/model-color.json`: `from`, the scan texture's colour of a fabric,
and `to`, that same fabric's real colour from a reference photo. Only the
samples' hue matters: the script keeps the scan's brightness. See the
"Scan colour" note under 3D Components in `CLAUDE.md`.

Last updated 2026-12-18. 30 scans: 22 corrected, 8 left alone on purpose.
Every scan now has a decision.

## Corrected from CA photos (9)

Each was checked by eye: texture before, texture after, CA photo.

| Scan | Accession | Fabric | Reference |
|---|---|---|---|
| dr-2026-27 | DR.2026.27 | White-ground floral print | CA rep 3713 |
| dr-2023-756 | DR.2023.756 | Silver-white brocade | CA rep 3444 (front) |
| dr-2023-791 | DR.2023.791 | White crepe | CA rep 3525 |
| dr-2026-30 | DR.2026.30 | White-ground print | CA rep 3747 |
| ens-2025-566 | ENS.2025.566 | White cotton | CA rep 4426 |
| dr-2025-443 | DR.2025.443 | Ivory silk (kept ivory) | CA rep 3672 |
| rb-2025-528 | RB.2025.528 | Ivory silk (kept ivory) | CA rep 5383 |
| ens-2023-14 | ENS.2023.14 | Tan corduroy (kept tan) | CA rep 3840 |
| ens-2023-342 | ENS.2023.342 | Cream and black stripes | CA rep 4071 |

## Corrected from RAW scanning photos (13)

One Sony A7 III RAW (`.ARW`) per garment. Each was decoded with the
camera's white balance, then the backdrop paper was measured and made
neutral (`backdrop`), except where the backdrop was unusable and the
camera's own white balance was kept (`camera`). The garment's colour was
sampled in a crop of the corrected photo. Checked by eye against the RAW crop.

The camera's clock in these files reads April 2018 to March 2020, well
before the scans reached the repo (September to December 2026): its date
was probably never set. Worth confirming that these are the scanning-session
shots.

| Scan | Accession | Fabric | Neutral from | Result |
|---|---|---|---|---|
| dr-2023-17 | DR.2023.17 | Black tulle, ivory satin bodice | backdrop | Satin matched to satin; less yellow, stays ivory |
| dr-2023-107 | DR.2023.107 | Brown woven panel | backdrop | Slight shift toward the photo's red-brown |
| dr-2025-432 | DR.2025.432 | Pink floral chiffon | backdrop | Pinker, less orange |
| dr-2025-433 | DR.2025.433 | White satin, yellow and blue print | backdrop | Yellow cast gone, ground silver-white |
| dr-2025-486 | DR.2025.486 | Beaded net on tan ground | backdrop | Less yellow, stays tan |
| dr-2025-549 | DR.2025.549 | Cream lace | backdrop | Less yellow, stays cream |
| dr-2026-118 | DR.2026.118 | Cream pleated silk | backdrop | Less yellow, stays cream |
| ens-2025-323 | ENS.2025.323 | Navy, teal, pink and green stripes | camera (backdrop box overlapped the hem) | Olive and khaki back to navy and teal |
| ens-2025-510 | ENS.2025.510 | Grey-blue print silk, cream panels | backdrop | Less yellow |
| ens-2026-124 | ENS.2026.124 | Navy with cream embroidery | backdrop | Navy bluer, embroidery cream instead of gold |
| st-2023-787 | ST.2023.787 | Cream boucle suit | camera (mixed light: backdrop in cool shadow) | Less yellow, stays cream |
| testdress1 | OTW.2023.780 | Blue-grey lace over a light ground | backdrop (already neutral) | Slightly cooler, closer to the photo's blue-grey |
| testdress4 | BD.2026.125 | Olive-gold brocade | backdrop (already neutral) | Yellow-gold toward the photo's olive-gold |

Most of these garments came out genuinely warm in the neutralised photos
(lace, tan net, cream silk), so their scans needed only a moderate shift,
much less than the white garments above.

## Left alone on purpose (8)

| Scan | Accession | Why |
|---|---|---|
| testdress2 | ENS.2023.802 | Texture is already neutral and matches its photo |
| dr-2023-28 | DR.2023.28 | Navy dress, no white fabric; scan reads grey-blue against violet-blue in the photo, a different problem from the warm cast |
| dr-2023-323 | DR.2023.323 | Mustard and black print, no white fabric |
| dr-2024-121 | DR.2024.121 | Metallic beading: the correction turned it pink-mauve. Highlights on beads don't give a usable sample |
| dr-2025-550 | DR.2025.550 | The RAW photo gave gains of about 1.0, so the scan already matches; not re-encoded for nothing. The photo is dimly lit, worth a second look with a better frame |
| jkt-2023-155 | JKT.2023.155 | Near-black velvet: the only bright texture parts (lining, collar) turned lilac, blue gain 2.4. A black garment gives no reliable sample |
| testdress0-repaired | none | The RAW photo gave gains of about 1.0, so the scan already matches. The backdrop is dark charcoal cloth, so the camera's white balance was the reference |
| testdress3 | OTW.2025.243 | No trustworthy neutral: the backdrop is in cool shadow while the coat is under the warm key light, and the camera's Auto white balance leaves tungsten warm. Both readings would make the scan warmer (red ×1.12, blue ×0.83), the opposite of the cast being fixed. Needs a frame with a grey card |

## Finding scans on the NAS

ENS.2025.510 was `scan-2026-10-26` until it got its accession number on
2026-10-27. The test scans may be filed as "Test Dress N": testdress1 is
OTW.2023.780, testdress3 is OTW.2025.243, testdress4 is BD.2026.125, and
testdress0 has no accession number.

### What scanning photos can and can't tell us

The texture is projected from the scanning photos, so if those photos have
the warm cast too, matching the texture to them changes nothing. They work
as a colour reference only if they let us find true neutral:

- **Best: RAW files** (`.CR3`, `.NEF`, `.ARW`, `.DNG`…). White balance can
  be set correctly after the fact, from a grey card or a neutral object.
- **Good: a grey card or colour checker in some frames.** It gives the
  exact correction for that session, even from JPEGs.
- **Usable: something known to be neutral in the frame**, such as a white
  dress form, a grey backdrop or a white label.
- **Not enough by themselves: JPEGs with nothing neutral in view.** If they
  look as beige as the scan, they confirm where the cast came from but
  can't fix it.

The comparison is still worth doing either way. If the source JPEGs look
right and only the texture is warm, the cast comes from the scanning
software's texturing step, and fixing that setting means future scans need
no correction.

Scans made in the same session under the same lights share the same cast.
So one grey card in one session's photos can correct every garment scanned
in that session.

### Adding a correction once photos arrive

Keep the photos outside the repo; they're large and not public.

1. Pick a fabric visible in both the photo and the scan, ideally white or
   the lightest fabric. Sample the same fabric on both sides: a
   garment-wide median can be dominated by a dark fabric in one and a
   light one in the other (dr-2023-17's satin went grey that way).
   With a RAW file, first make the backdrop neutral, unless the backdrop
   is lit by a different light than the garment.
2. Sample it in the photo from a crop inside the garment, never the
   backdrop or the dress form. On glossy silk or satin, use the crop's
   median, not its brightest pixels: sheen reflects the light and reads
   near-neutral, which over-corrects (rb-2025-528 went grey-green that way).
3. Sample the same fabric in the texture for `from`
   (`--suggest` is a starting guess).
4. Add `{ "from": [...], "to": [...], "photo": "...", "note": "..." }` to
   `scripts/model-color.json`.
5. `npm run correct-model-color -- --preview <scan>` and compare the
   before/after images against the photo.
6. `npm run correct-model-color -- <scan>`, then move the row up to
   "Corrected" here.
