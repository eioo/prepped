import { expect, test } from "bun:test";
import { decodeBase64Image, getUploadPath, MAX_IMAGE_SIZE_BYTES } from "../src/lib/images";

test("rejects upload paths outside the managed directory", () => {
  expect(getUploadPath("../../package.json")).toBeNull();
  expect(getUploadPath("/etc/passwd")).toBeNull();
});

test("rejects oversized base64 data before image processing", () => {
  const oversizedPayload = "A".repeat(Math.ceil((MAX_IMAGE_SIZE_BYTES * 4) / 3) + 8);
  expect(() => decodeBase64Image(oversizedPayload)).toThrow(/File too large/);
});
