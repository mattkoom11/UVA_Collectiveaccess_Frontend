import { describe, it, expect } from "vitest";
import { zoomOrigin } from "./zoomOrigin";

describe("zoomOrigin", () => {
  it("returns the origin of the tile template", () => {
    expect(zoomOrigin("https://media.example.org/zoom/{representation_id}.dzi")).toBe("https://media.example.org");
  });

  it("keeps a non-default port", () => {
    expect(zoomOrigin("http://localhost:8089/zoom/{representation_id}.dzi")).toBe("http://localhost:8089");
  });

  it("returns nothing when unset or not an http(s) URL", () => {
    expect(zoomOrigin(undefined)).toBeUndefined();
    expect(zoomOrigin("not a url")).toBeUndefined();
    expect(zoomOrigin("javascript:alert(1)//{representation_id}")).toBeUndefined();
  });
});
