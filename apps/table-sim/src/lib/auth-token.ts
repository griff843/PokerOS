/** Session token derived from the passcode, so the cookie cannot be guessed. */
export async function authTokenFor(passcode: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`poker-os:${passcode}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
