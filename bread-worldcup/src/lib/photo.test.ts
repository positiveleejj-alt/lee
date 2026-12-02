import { describe, expect, test } from "vitest";
import { breadPhotoPath } from "./photo";

describe("breadPhotoPath", () => {
  test("maps a bread id to its photo file under /breads", () => {
    expect(breadPhotoPath("b01")).toBe("/breads/b01.jpg");
    expect(breadPhotoPath("b64")).toBe("/breads/b64.jpg");
  });

  test("never lets an id escape the /breads folder", () => {
    expect(breadPhotoPath("../secret")).toBe("/breads/secret.jpg");
    expect(breadPhotoPath("b01/../../x")).toBe("/breads/b01x.jpg");
  });
});
