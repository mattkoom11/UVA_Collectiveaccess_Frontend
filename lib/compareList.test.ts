import { describe, it, expect } from "vitest";
import type { Garment } from "@/types/garment";
import {
  MAX_COMPARE,
  addCompareId,
  allSame,
  parseCompareIds,
  removeCompareId,
  searchCompareCandidates,
} from "./compareList";

const g = (id: string, extra: Partial<Garment> = {}): Garment => ({ id, slug: id, label: id, images: [], ...extra });

describe("parseCompareIds", () => {
  it("splits, trims, drops blanks and duplicates", () => {
    expect(parseCompareIds(" a, b,,a ,c")).toEqual(["a", "b", "c"]);
  });

  it("caps at the maximum", () => {
    expect(parseCompareIds("a,b,c,d,e,f")).toHaveLength(MAX_COMPARE);
  });

  it("returns nothing for an empty or missing param", () => {
    expect(parseCompareIds(null)).toEqual([]);
    expect(parseCompareIds("")).toEqual([]);
  });
});

describe("addCompareId / removeCompareId", () => {
  it("adds a new id", () => {
    expect(addCompareId(["a"], "b")).toEqual(["a", "b"]);
  });

  it("leaves the list alone when the id is present or the list is full", () => {
    const one = ["a"];
    expect(addCompareId(one, "a")).toBe(one);
    const full = ["a", "b", "c", "d"];
    expect(addCompareId(full, "e")).toBe(full);
  });

  it("removes an id", () => {
    expect(removeCompareId(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });
});

describe("searchCompareCandidates", () => {
  const list = [
    g("1", { label: "Silk evening dress", accessionNumber: "DR.2025.443" }),
    g("2", { label: "Wool coat", work_type: "Overcoat" }),
    g("3", { label: "Cotton day dress" }),
  ];

  it("matches every term across label, accession number and type", () => {
    expect(searchCompareCandidates(list, "dress silk", []).map((x) => x.id)).toEqual(["1"]);
    expect(searchCompareCandidates(list, "dr.2025", []).map((x) => x.id)).toEqual(["1"]);
    expect(searchCompareCandidates(list, "overcoat", []).map((x) => x.id)).toEqual(["2"]);
  });

  it("skips selected garments and respects the limit", () => {
    expect(searchCompareCandidates(list, "dress", ["1"]).map((x) => x.id)).toEqual(["3"]);
    expect(searchCompareCandidates(list, "", [], 2)).toHaveLength(2);
  });
});

describe("allSame", () => {
  it("is true only for two or more equal, non-empty values", () => {
    expect(allSame(["Silk", "silk"])).toBe(true);
    expect(allSame(["Silk", "Wool"])).toBe(false);
    expect(allSame(["", ""])).toBe(false);
    expect(allSame(["Silk"])).toBe(false);
  });
});
