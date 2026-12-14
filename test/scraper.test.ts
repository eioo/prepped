import { expect, test } from "bun:test";
import { isInstagramUrl, isTikTokUrl, scrapePlatform } from "../src/lib/scraper/platforms";

test("recognises supported platform URLs", () => {
  expect(isInstagramUrl("https://www.instagram.com/reel/abc123/")).toBe(true);
  expect(isInstagramUrl("https://instagram.com/p/abc123/")).toBe(true);
  expect(isInstagramUrl("https://example.com/instagram.com/reel/abc123")).toBe(false);

  expect(isTikTokUrl("https://www.tiktok.com/@chef/video/123")).toBe(true);
  expect(isTikTokUrl("https://tiktok.com/@chef/video/123")).toBe(true);
  expect(isTikTokUrl("https://example.com/@chef/video/123")).toBe(false);
  expect(isTikTokUrl("not a url")).toBe(false);
});

test("leaves ordinary sites to the HTML pipeline", async () => {
  await expect(scrapePlatform("https://example.com/recipe")).resolves.toBeNull();
});
