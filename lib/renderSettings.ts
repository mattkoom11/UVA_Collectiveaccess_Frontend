import { NeutralToneMapping } from "three";

/**
 * Tone mapping for every canvas that shows a garment scan. R3F defaults to
 * ACES Filmic, which desaturates and skews warm colours toward yellow, so
 * white fabric came out beige. Khronos PBR Neutral is built for product
 * views: under white light an sRGB texture renders as its own colours, with
 * only the brightest highlights compressed.
 *
 * Passed through the Canvas `gl` prop, which R3F applies after its own
 * defaults on every configure, so it isn't reset to ACES.
 */
export const SCAN_TONE_MAPPING = NeutralToneMapping;
