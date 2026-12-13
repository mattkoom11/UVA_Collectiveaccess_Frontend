/**
 * Builds the catalog snapshot (data/ca-garments-cache.json) from
 * CollectiveAccess, so the site starts from a file instead of reading
 * every record from CA on its first request.
 *
 *   npm run build-catalog                 # needs CA_BASE_URL, CA_USERNAME, CA_PASSWORD
 *   npm run build-catalog -- --dry-run    # report counts, write nothing
 *
 * Reads .env.local the same way `next dev` does. Only public records with a
 * photo or 3D model are written (lib/catalog.ts). The file is replaced only
 * when the new catalog is non-empty and passes the email check, so a failed
 * run never empties the site.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  // Imported after the env is loaded: the CA client reads it at first use.
  const { isCAConfigured } = await import("@/lib/collectiveAccess");
  const { buildCatalog } = await import("@/lib/catalog");
  const { saveDiskCache } = await import("@/lib/garments");

  if (!isCAConfigured()) {
    console.error("Set CA_BASE_URL, CA_USERNAME and CA_PASSWORD (for example in .env.local).");
    process.exit(2);
  }

  const started = Date.now();
  console.log(`Reading public records from ${process.env.CA_BASE_URL} ...`);
  const result = await buildCatalog();
  const seconds = Math.round((Date.now() - started) / 1000);

  const photos = result.garments.reduce((n, g) => n + g.images.length, 0);
  const zoomable = result.garments.reduce((n, g) => n + (g.zoomImages ?? []).filter(Boolean).length, 0);
  console.log(`Public records:          ${result.publicCount}`);
  console.log(`With a photo or model:   ${result.garments.length} (${photos} photos, ${zoomable} with a zoom-tile link)`);
  console.log(`Left out, no media yet:  ${result.withoutMedia.length}`);
  console.log(`Took ${seconds}s`);

  if (result.emailLike.length) {
    console.error(`Not written: email-like text in ${result.emailLike.join(", ")}`);
    process.exit(1);
  }
  if (!result.garments.length) {
    console.error("Not written: no public record has a photo or model yet.");
    process.exit(1);
  }
  if (dryRun) {
    console.log("Dry run: nothing written.");
    return;
  }
  if (!saveDiskCache(result.garments)) process.exit(1);
  console.log("Wrote data/ca-garments-cache.json. Restart the site or use Admin > Sync to load it.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
