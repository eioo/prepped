import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { assertPublicHttpUrl, fetchPublicHttpUrl, UnsafeUrlError } from "../src/lib/url-safety";

afterEach(() => {
  mock.restore();
});

test("rejects local and private network targets", async () => {
  for (const url of [
    "http://127.0.0.1",
    "http://10.0.0.1",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]",
    "http://service.internal",
  ]) {
    await expect(assertPublicHttpUrl(url)).rejects.toThrow(UnsafeUrlError);
  }
});

test("validates redirect destinations before following them", async () => {
  spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, {
      status: 302,
      headers: { location: "http://127.0.0.1/private" },
    }),
  );

  await expect(fetchPublicHttpUrl("https://93.184.216.34/recipe")).rejects.toThrow(UnsafeUrlError);
});

test("returns a normal response from a public target", async () => {
  spyOn(globalThis, "fetch").mockResolvedValue(new Response("recipe", { status: 200 }));

  const response = await fetchPublicHttpUrl("https://93.184.216.34/recipe");
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("recipe");
});
