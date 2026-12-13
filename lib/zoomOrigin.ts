/**
 * The origin deep-zoom descriptors (.dzi) are fetched from, taken from
 * CA_ZOOM_URL_TEMPLATE. OpenSeadragon reads each descriptor with fetch/XHR, so
 * proxy.ts adds this origin to the CSP's connect-src; the tiles themselves are
 * plain images, already allowed by img-src. That host must also answer the
 * descriptor request with an Access-Control-Allow-Origin header.
 */
export function zoomOrigin(template = process.env.CA_ZOOM_URL_TEMPLATE): string | undefined {
  if (!template) return undefined;
  try {
    const url = new URL(template.replaceAll("{representation_id}", "0"));
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
}
