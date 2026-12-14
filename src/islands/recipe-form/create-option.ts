/**
 * Creates a tag or collection by name. Returns the created option, or null when
 * the request failed or the response did not contain an id.
 */
export async function createOption<T extends { id: number }>(
  path: string,
  name: string,
): Promise<T | null> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const option = (await res.json()) as T;
    return option?.id ? option : null;
  } catch {
    return null;
  }
}
