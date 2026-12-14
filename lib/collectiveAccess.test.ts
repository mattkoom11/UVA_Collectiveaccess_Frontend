import { describe, it, expect, vi, afterEach } from "vitest";
import { DETAIL_BUNDLES, getCollectiveAccessClient, isYesValue, orderRepresentations, parseModelEntries, zoomUrlFor, type CAObject } from "./collectiveAccess";

// isPublic() does not touch the network or config, so a single client
// instance (constructed with dummy config) is safe to reuse across cases.
const client = getCollectiveAccessClient({
  baseUrl: "https://example.invalid",
  username: "test",
  password: "test",
});

function record(access: unknown, publicDisplay?: unknown): CAObject {
  return {
    object_id: 1,
    idno: "TEST.1",
    type_id: 1,
    access,
    ...(publicDisplay === undefined
      ? {}
      : { "ca_objects.web_display_settings": { "1": { en_US: { public_display: publicDisplay } } } }),
  };
}

describe("isPublic: CA access decides, public_display = no overrides", () => {
  it("is public when access is 1, in the API's {value} shape or bare", () => {
    expect(client.isPublic(record({ value: 1, display_text: { en_US: "accessible to public" } }))).toBe(true);
    expect(client.isPublic(record(1))).toBe(true);
    expect(client.isPublic(record("1"))).toBe(true);
  });

  it.each([0, 2, "0", "2", null, undefined, { value: 0 }, { value: 2 }])(
    "is not public when access is %j (internal or restricted)",
    (access) => {
      expect(client.isPublic(record(access))).toBe(false);
    }
  );

  it("fails closed when the record has no access field at all", () => {
    expect(client.isPublic({ object_id: 1, idno: "TEST.1", type_id: 1 })).toBe(false);
  });

  it.each(["no", "No", "0", "false", false, 0])("hides a public record whose public_display is %j", (pd) => {
    expect(client.isPublic(record({ value: 1 }, pd))).toBe(false);
  });

  it.each(["yes", "", null, "maybe"])("keeps a public record whose public_display is %j", (pd) => {
    expect(client.isPublic(record({ value: 1 }, pd))).toBe(true);
  });

  it("public_display = yes cannot make a non-public record public", () => {
    expect(client.isPublic(record({ value: 0 }, "yes"))).toBe(false);
  });

  it("reads public_display entries without an en_US wrapper", () => {
    const obj: CAObject = { ...record({ value: 1 }), "ca_objects.web_display_settings": { "1": { public_display: "no" } } };
    expect(client.isPublic(obj)).toBe(false);
  });
});

describe("isYesValue", () => {
  it.each([true, 1, "yes", "Yes", "1", "true"])("reads %j as yes", (v) => {
    expect(isYesValue(v)).toBe(true);
  });

  it.each([false, 0, "no", "", undefined, null, 742])("reads %j as no", (v) => {
    expect(isYesValue(v)).toBe(false);
  });
});

describe("parseModelEntries", () => {
  it("keeps full URLs and site paths, with role and format", () => {
    expect(
      parseModelEntries([
        { model_file_reference: "https://cdn.example.invalid/dress.glb", model_format: "GLB", model_role: "web_preview" },
        { model_file_reference: "/models/dress-full.glb", model_role: "full_detail" },
      ])
    ).toEqual([
      { url: "https://cdn.example.invalid/dress.glb", role: "web_preview", format: "GLB" },
      { url: "/models/dress-full.glb", role: "full_detail" },
    ]);
  });

  it("drops bare filenames and empty references", () => {
    expect(
      parseModelEntries([
        { model_file_reference: "dress_final_v2.glb" },
        { model_file_reference: "" },
        { model_format: "GLB" },
      ])
    ).toEqual([]);
  });

  it.each([
    ["web_preview", "web_preview"],
    ["Web preview", "web_preview"],
    ["Full Detail", "full_detail"],
    ["archival-master", "archival_master"],
    ["something else", undefined],
    [42, undefined],
  ])("normalizes role %j to %j", (raw, expected) => {
    const [model] = parseModelEntries([{ model_file_reference: "/m.glb", model_role: raw }]);
    expect(model.role).toBe(expected);
  });
});

describe("convertToGarment — runway fields", () => {
  const base: CAObject = { object_id: 7, idno: "DR.1925.001", type_id: 1 };

  it("reads the runway flag, runway order and 3D files", () => {
    const garment = client.convertToGarment({
      ...base,
      "ca_objects.web_display_settings": {
        "1": { en_US: { public_display: "yes", featured_on_runway: "yes", homepage_order: "3" } },
      },
      "ca_objects.object_3d_documentation": {
        "10": { en_US: { model_file_reference: "https://x.invalid/full.glb", model_role: "full_detail" } },
        "11": { en_US: { model_file_reference: "https://x.invalid/preview.glb", model_role: "web_preview" } },
      },
    });
    expect(garment.featuredOnRunway).toBe(true);
    expect(garment.runwayOrder).toBe(3);
    expect(garment.models).toHaveLength(2);
    expect(garment.model3d_url).toBe("https://x.invalid/preview.glb");
  });

  it("leaves 3D fields unset and the flag off when CA has none", () => {
    const garment = client.convertToGarment(base);
    expect(garment.featuredOnRunway).toBe(false);
    expect(garment.runwayOrder).toBeUndefined();
    expect(garment.models).toBeUndefined();
    expect(garment.model3d_url).toBeUndefined();
  });
});

// Shapes copied verbatim from a CollectiveAccess 2.0.12 test install running
// the revised profile (uva_fashion_completed.xml, 2026-12-07): List values come
// back as their label ("Yes"), `date_range` is one DateRange element, and the
// color field is `color_name` because `color` is a reserved code.
describe("convertToGarment — live CA 2.0.12 response shapes", () => {
  const live: CAObject = {
    object_id: 1,
    idno: "TEST.001", // no year, so the era must come from date_range, not the idno fallback
    type_id: 23,
    access: { value: 1, display_text: { en_US: "accessible to public" } }, // shape seen live, 2026-12-13
    "ca_objects.web_display_settings": {
      "1": { en_US: { featured_on_runway: "No", public_display: "Yes", homepage_order: "3", web_slug: "test-walking-dress" } },
    },
    "ca_objects.date_range": {
      "2": { en_US: { date_range: "1885 – 1890", date_range_sort_: "1885.01010000000000000000/1890.12312359590000000000" } },
    },
    "ca_objects.color_location": {
      "3": { en_US: { color_name: "blue", color_location_field: null } },
    },
  };

  it("treats public access as public and 'No' as not featured", () => {
    expect(client.isPublic(live)).toBe(true);
    const garment = client.convertToGarment(live);
    expect(garment.featuredOnRunway).toBe(false);
    expect(garment.runwayOrder).toBe(3);
  });

  it("reads the single DateRange for the date and the era", () => {
    const garment = client.convertToGarment(live);
    expect(garment.date).toBe("1885 – 1890");
    expect(garment.era).toBe("pre-1920");
  });

  it("reads colors from color_name", () => {
    expect(client.convertToGarment(live).colors).toEqual(["blue"]);
  });

  it("takes the decade from the sortable range when no start date is given", () => {
    expect(client.convertToGarment(live).decade).toBe("1880s");
  });

  // Verbatim shape from the UVA install (2026-12-13).
  it("prefers the archive's written date over the range", () => {
    const garment = client.convertToGarment({
      ...live,
      "ca_objects.date_display": { "20": { en_US: { date_display: "Late 19thc-early 20thc, 1880-1920" } } },
    });
    expect(garment.date).toBe("Late 19thc-early 20thc, 1880-1920");
    expect(garment.era).toBe("pre-1920");
  });
});

// Verbatim from the same CA 2.0.12 test install after `model_role` was added
// to object_3d_documentation (2026-12-07). CA returns the role as its label and
// lists the full-detail entry first, so the preview must be chosen by role.
describe("convertToGarment — live CA 2.0.12 3D model entries", () => {
  const live: CAObject = {
    object_id: 1,
    idno: "TEST.001",
    type_id: 23,
    "ca_objects.object_3d_documentation": {
      "2": { en_US: { model_role: "Full detail", model_format: "GLB", scan_method: null, scan_date: "", scan_date_sort_: null,
                      processing_software: null, polycount: null, texture_notes: null, viewer_settings: null,
                      model_file_reference: "https://models.example.invalid/test-dress-full.glb" } },
      "3": { en_US: { viewer_settings: null, texture_notes: null, polycount: null, processing_software: null, scan_date: "",
                      scan_date_sort_: null, scan_method: null, model_format: "GLB", model_role: "Web preview",
                      model_file_reference: "https://models.example.invalid/test-dress-preview.glb" } },
    },
  };

  it("maps role labels to role codes", () => {
    const roles = client.convertToGarment(live).models.map((m: { role?: string }) => m.role);
    expect(roles).toEqual(["full_detail", "web_preview"]);
  });

  it("loads the web preview first even though full detail is listed first", () => {
    expect(client.convertToGarment(live).model3d_url).toBe("https://models.example.invalid/test-dress-preview.glb");
  });
});

// Verbatim web_display_settings for ENS.2023.802 from the CA 2.0.12 test
// install after the orientation fields were added (2026-12-07). Rotation is a
// Numeric field (Integer columns are unsigned in CA, so negatives fail) and
// comes back as a string.
describe("convertToGarment — orientation fields from CA", () => {
  const base: CAObject = { object_id: 3, idno: "ENS.2023.802", type_id: 35 };
  const live: CAObject = {
    ...base,
    "ca_objects.web_display_settings": {
      "13": { en_US: { featured_on_runway: "Yes", public_display: "Yes", homepage_order: null, web_slug: "test-dress-2",
                       model_rotation_y: "-135", orientation_reviewed: "Yes" } },
    },
  };

  it("reads a negative rotation and the reviewed flag", () => {
    const garment = client.convertToGarment(live);
    expect(garment.model3d_rotationY).toBe(-135);
    expect(garment.orientationReviewed).toBe(true);
  });

  it("treats a blank review flag as unreviewed and leaves rotation unset", () => {
    const garment = client.convertToGarment({
      ...base,
      "ca_objects.web_display_settings": { "13": { en_US: { public_display: "Yes", model_rotation_y: null, orientation_reviewed: null } } },
    });
    expect(garment.orientationReviewed).toBe(false);
    expect(garment.model3d_rotationY).toBeUndefined();
  });
});

// CA's REST find and browse services cache each identical request's response
// for __CA_SERVICE_API_CACHE_TTL__ (an hour by default), separately from
// search.conf's cache_timeout. Found 2026-12-07 on the CA 2.0.12 test install:
// find?q=* kept returning deleted records and missing new ones for the hour.
describe("CA requests bypass the find/browse response cache", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubbedClient() {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      urls.push(String(url));
      return { ok: true, json: async () => ({ ok: 1, results: [] }) };
    }));
    const c = getCollectiveAccessClient({ baseUrl: "https://ca.invalid", username: "u", password: "p" });
    vi.spyOn(c as any, "getToken").mockResolvedValue("tok");
    return { c, urls };
  }

  it("adds noCache=1 to object and set searches", async () => {
    const { c, urls } = stubbedClient();
    await c.fetchObjects({ q: "*" });
    await c.fetchSetObjectIds("web-collection");
    const finds = urls.filter((u) => u.includes("/find/"));
    expect(finds.length).toBe(2);
    for (const u of finds) expect(new URL(u).searchParams.get("noCache")).toBe("1");
  });

  it("leaves item requests alone (the item service has no response cache)", async () => {
    const { c, urls } = stubbedClient();
    await c.fetchObjectById("7");
    expect(new URL(urls[0]).searchParams.has("noCache")).toBe(false);
  });
});

// Found 2026-12-07 running the site against the CA test install: slugs were
// rebuilt from the idno, so /garments/test-dress-2 (web_slug) 404'd once the
// site read from CA.
describe("convertToGarment — slug", () => {
  it("uses web_slug when CA has one", () => {
    const garment = client.convertToGarment({
      object_id: 3, idno: "ENS.2023.802", type_id: 35,
      "ca_objects.web_display_settings": { "13": { en_US: { public_display: "Yes", web_slug: "test-dress-2" } } },
    });
    expect(garment.slug).toBe("test-dress-2");
  });

  it("falls back to a slug built from the idno", () => {
    const garment = client.convertToGarment({ object_id: 6, idno: "DR.2023.17", type_id: 1 });
    expect(garment.slug).toBe("dr-2023-17");
  });
});

// condition_report shape copied from the CA 2.0.12 test install (ENS.2023.802,
// 2026-12-07). The site shows the full sentence, as the static data does; the
// bare term is the fallback when no report has a description.
describe("convertToGarment — condition", () => {
  const base: CAObject = { object_id: 3, idno: "ENS.2023.802", type_id: 35 };
  const report = (id: string, term: string, description: string | null) => ({
    [id]: { en_US: { condition_term: term, examiner_name: null, examination_date: "", examination_date_sort_: null,
                     condition_issues: null, condition_description: description, treatment_plan: null, treatment_completed: null } },
  });

  it("shows the condition report's sentence", () => {
    const garment = client.convertToGarment({
      ...base,
      "ca_objects.condition": { "19": { en_US: { condition: "good" } } },
      "ca_objects.condition_report": report("20", "good", "The condition is good with some overall wear and dirt."),
    });
    expect(garment.condition).toBe("The condition is good with some overall wear and dirt.");
  });

  it("uses the most recent report when there are several", () => {
    const garment = client.convertToGarment({
      ...base,
      "ca_objects.condition_report": {
        ...report("20", "good", "The condition is good."),
        ...report("31", "fair", "The condition is fair with a new tear at the hem."),
      },
    });
    expect(garment.condition).toBe("The condition is fair with a new tear at the hem.");
  });

  it("falls back to the condition term without a described report", () => {
    const garment = client.convertToGarment({
      ...base,
      "ca_objects.condition": { "19": { en_US: { condition: "fair" } } },
      "ca_objects.condition_report": report("20", "fair", null),
    });
    expect(garment.condition).toBe("fair");
  });
});

// Representation shape from the CA 2.0.12 test install with
// item_service_media_versions = [preview170, large, original] (2026-12-07).
// preview170 is 128x170, too small for collection cards; large is 700x933.
describe("fetchObjectImages — thumbnail size", () => {
  afterEach(() => vi.unstubAllGlobals());

  function clientReturning(urls: Record<string, string>) {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, representations: { "25": { representation_id: "25", urls } } }),
    })));
    const c = getCollectiveAccessClient({ baseUrl: "https://ca.invalid", username: "u", password: "p" });
    vi.spyOn(c as any, "getToken").mockResolvedValue("tok");
    return c;
  }

  it("uses the large version when CA returns it", async () => {
    const c = clientReturning({
      preview170: "https://ca.invalid/media/x_preview170.jpg",
      large: "https://ca.invalid/media/x_large.jpg",
      original: "https://ca.invalid/media/x_original.png",
    });
    const [img] = await c.fetchObjectImages("1");
    expect(img.thumbnail_url).toBe("https://ca.invalid/media/x_large.jpg");
    expect(img.url).toBe("https://ca.invalid/media/x_original.png");
  });

  it("falls back to preview170 when the server does not return large", async () => {
    const c = clientReturning({
      preview170: "https://ca.invalid/media/y_preview170.jpg",
      original: "https://ca.invalid/media/y_original.png",
    });
    const [img] = await c.fetchObjectImages("2");
    expect(img.thumbnail_url).toBe("https://ca.invalid/media/y_preview170.jpg");
  });
});

describe("orderRepresentations", () => {
  const ids = (reps: { representation_id: string }[]) => reps.map((r) => r.representation_id);

  it("puts the primary photo first, then follows rank", () => {
    const reps = [
      { representation_id: "10", rank: "1" },
      { representation_id: "11", rank: "3" },
      { representation_id: "12", rank: "2", is_primary: "1" },
      { representation_id: "13", rank: "0" },
    ];
    expect(ids(orderRepresentations(reps))).toEqual(["12", "13", "10", "11"]);
  });

  it("falls back to numeric id order when rank is missing", () => {
    const reps = [{ representation_id: "100" }, { representation_id: "20" }, { representation_id: "3" }];
    expect(ids(orderRepresentations(reps))).toEqual(["3", "20", "100"]);
  });
});

describe("zoomUrlFor", () => {
  it("fills the representation id into the template", () => {
    expect(zoomUrlFor("42", "https://media.invalid/zoom/{representation_id}.dzi")).toBe(
      "https://media.invalid/zoom/42.dzi"
    );
  });

  it("returns nothing without a template or a numeric id", () => {
    expect(zoomUrlFor("42", undefined)).toBeUndefined();
    expect(zoomUrlFor("../x", "https://media.invalid/{representation_id}.dzi")).toBeUndefined();
  });
});

describe("convertToGarment — photos and zoom links", () => {
  const object: CAObject = { object_id: 5, idno: "DR.2023.17", type_id: 1 };

  it("keeps zoom links aligned with photos when one photo has no URL", () => {
    const g = client.convertToGarment(object, [
      { media_id: "1", url: "https://ca.invalid/a.jpg", zoom_url: "https://ca.invalid/z/1.dzi" },
      { media_id: "2", url: "" , zoom_url: "https://ca.invalid/z/2.dzi" },
      { media_id: "3", url: "https://ca.invalid/c.jpg" },
    ]);
    expect(g.images).toEqual(["https://ca.invalid/a.jpg", "https://ca.invalid/c.jpg"]);
    expect(g.zoomImages).toEqual(["https://ca.invalid/z/1.dzi", null]);
  });

  it("leaves zoomImages out when no photo has tiles", () => {
    const g = client.convertToGarment(object, [{ media_id: "1", url: "https://ca.invalid/a.jpg" }]);
    expect(g.zoomImages).toBeUndefined();
  });
});

describe("storage location stays out of the public catalog", () => {
  it("is not requested from CA", () => {
    expect(DETAIL_BUNDLES).not.toMatch(/storage/i);
  });

  it("is dropped even if CA sends it", () => {
    const garment = client.convertToGarment({
      object_id: 8, idno: "DR.2024.1", type_id: 1,
      "ca_objects.storage_location": { "1": { en_US: { storage_location: "Box 12, Shelf C" } } },
    });
    expect(JSON.stringify(garment)).not.toMatch(/Box 12|storage/i);
  });
});

describe("provenance stays out of the public catalog", () => {
  // Decided 2026-12-13: provenance text often names donors or previous owners,
  // and the publishing check can't recognise a name.
  it("is not requested from CA", () => {
    expect(DETAIL_BUNDLES).not.toMatch(/provenance/i);
  });

  it("is dropped even if CA sends it", () => {
    const garment = client.convertToGarment({
      object_id: 9, idno: "DR.2024.2", type_id: 1,
      "ca_objects.provenance": { "1": { en_US: { provenance: "Worn by Jane Doe's grandmother" } } },
    });
    expect(JSON.stringify(garment)).not.toMatch(/Jane Doe|provenance/i);
  });
});
