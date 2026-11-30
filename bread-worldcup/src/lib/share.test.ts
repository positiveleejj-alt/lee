import { describe, expect, test, vi } from "vitest";
import { getBread } from "@/data/breads";
import { parseResult, resultPath, shareResult, shareText } from "./share";

describe("result links", () => {
  test("resultPath builds /result?w=..&r=..", () => {
    expect(resultPath("b11", "b03")).toBe("/result?w=b11&r=b03");
  });

  test("parseResult returns both breads for valid ids", () => {
    const r = parseResult({ w: "b11", r: "b03" });
    expect(r?.winner.id).toBe("b11");
    expect(r?.runnerUp.id).toBe("b03");
  });

  test("parseResult returns null when w or r is missing", () => {
    expect(parseResult({ w: "b11" })).toBeNull();
    expect(parseResult({ r: "b03" })).toBeNull();
    expect(parseResult({})).toBeNull();
  });

  test("parseResult returns null for unknown ids", () => {
    expect(parseResult({ w: "zzz", r: "b03" })).toBeNull();
    expect(parseResult({ w: "b11", r: "b99" })).toBeNull();
  });

  test("parseResult returns null when winner equals runnerUp", () => {
    expect(parseResult({ w: "b11", r: "b11" })).toBeNull();
  });

  test("parseResult takes the first value when a param is repeated", () => {
    expect(parseResult({ w: ["b11", "b05"], r: "b03" })?.winner.id).toBe("b11");
  });

  test("shareText mentions the shop and bread name", () => {
    const b = getBread("b11")!;
    const text = shareText(b);
    expect(text).toContain("성심당");
    expect(text).toContain("잠봉뵈르");
  });
});

describe("shareResult", () => {
  const args = ["https://x.test/result?w=b11&r=b03", "내 인생 빵"] as const;

  test("uses navigator.share when available", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    await expect(shareResult(...args, { share })).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ url: args[0], text: args[1] });
  });

  test("falls back to clipboard when share is missing or rejects", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(shareResult(...args, { clipboard: { writeText } })).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(args[0]);
    const share = vi.fn().mockRejectedValue(new Error("nope"));
    await expect(shareResult(...args, { share, clipboard: { writeText } })).resolves.toBe("copied");
  });

  test('returns "manual" when neither works', async () => {
    await expect(shareResult(...args, {})).resolves.toBe("manual");
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    await expect(shareResult(...args, { clipboard: { writeText } })).resolves.toBe("manual");
  });

  test('treats a user-cancelled share as "manual" without copying', async () => {
    const abort = Object.assign(new Error("cancelled"), { name: "AbortError" });
    const share = vi.fn().mockRejectedValue(abort);
    const writeText = vi.fn();
    await expect(shareResult(...args, { share, clipboard: { writeText } })).resolves.toBe("manual");
    expect(writeText).not.toHaveBeenCalled();
  });
});
