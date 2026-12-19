import { describe, expect, it } from "vitest";
import { DETAIL_ENTER_DISTANCE, DETAIL_LEAVE_DISTANCE, pickDetailSlots } from "./detailBudget";

const at = (id: string, x: number) => ({ id, position: [x, 0, 0] as [number, number, number] });
const camera: [number, number, number] = [0, 0, 0];

describe("pickDetailSlots", () => {
  it("picks the nearest garments within reach, up to the budget", () => {
    const slots = [at("far", 10), at("b", 2), at("a", 1), at("c", 3)];
    expect(pickDetailSlots(camera, slots, 2)).toEqual(["a", "b"]);
  });

  it("picks nothing with a zero budget, or when nothing is near", () => {
    expect(pickDetailSlots(camera, [at("a", 1)], 0)).toEqual([]);
    expect(pickDetailSlots(camera, [at("a", DETAIL_ENTER_DISTANCE + 0.1)], 2)).toEqual([]);
  });

  it("lets a garment keep its detail between the enter and leave distances", () => {
    const between = (DETAIL_ENTER_DISTANCE + DETAIL_LEAVE_DISTANCE) / 2;
    const slots = [at("a", between)];
    expect(pickDetailSlots(camera, slots, 2)).toEqual([]); // not yet
    expect(pickDetailSlots(camera, slots, 2, new Set(["a"]))).toEqual(["a"]); // keeps it
    expect(pickDetailSlots(camera, [at("a", DETAIL_LEAVE_DISTANCE + 0.1)], 2, new Set(["a"]))).toEqual([]);
  });

  it("still gives a nearer garment priority over one being kept", () => {
    const slots = [at("kept", 4.5), at("near", 1)];
    expect(pickDetailSlots(camera, slots, 1, new Set(["kept"]))).toEqual(["near"]);
  });

  it("breaks ties by id and returns ids sorted", () => {
    expect(pickDetailSlots(camera, [at("b", 1), at("a", -1), at("c", 1)], 2)).toEqual(["a", "b"]);
  });
});
