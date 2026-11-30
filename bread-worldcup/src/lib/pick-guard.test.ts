import { describe, expect, test } from "vitest";
import { createPickGuard } from "./pick-guard";

describe("createPickGuard", () => {
  test("accepts the first pick and rejects picks inside the lockout window", () => {
    let t = 1000;
    const accept = createPickGuard(300, () => t);
    expect(accept()).toBe(true);
    t += 80;
    expect(accept()).toBe(false);
    t += 219;
    expect(accept()).toBe(false);
  });

  test("accepts again once the window has passed", () => {
    let t = 0;
    const accept = createPickGuard(300, () => t);
    expect(accept()).toBe(true);
    t = 300;
    expect(accept()).toBe(true);
  });

  test("a rejected pick does not extend the window", () => {
    let t = 0;
    const accept = createPickGuard(300, () => t);
    accept();
    t = 200;
    accept();
    t = 300;
    expect(accept()).toBe(true);
  });
});
