import { beforeEach, describe, expect, it } from "vitest";
import { MAX_FIRST_REVEALS_PER_FRAME, resetRevealBudget, takeFirstReveal } from "./revealBudget";

describe("takeFirstReveal", () => {
  beforeEach(() => resetRevealBudget());

  it("allows only the budgeted number of first reveals per frame", () => {
    const granted = Array.from({ length: 5 }, () => takeFirstReveal(10)).filter(Boolean).length;
    expect(granted).toBe(MAX_FIRST_REVEALS_PER_FRAME);
  });

  it("renews the budget on the next frame", () => {
    takeFirstReveal(1);
    expect(takeFirstReveal(1)).toBe(false);
    expect(takeFirstReveal(2)).toBe(true);
  });
});
