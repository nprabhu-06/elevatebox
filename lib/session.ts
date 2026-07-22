/**
 * Edge-compatible session helpers using the Web Crypto API (no Node.js builtins).
 * Safe to import from middleware.ts which runs on the Edge runtime.
 *
 * Cookie format: `{userId}.{base64url(HMAC-SHA256(userId, secret))}`
 */

export const COOKIE_NAME = "session";

async function getKey(): Promise<CryptoKey> {
  const secret = process.env.COOKIE_SECRET ?? "change-me-in-production";
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSession(userId: number): Promise<string> {
  const key = await getKey();
  const payload = new TextEncoder().encode(String(userId));
  const sigBuffer = await crypto.subtle.sign("HMAC", key, payload);
  const sig = Buffer.from(sigBuffer).toString("base64url");
  return `${userId}.${sig}`;
}

/**
 * Returns the numeric userId if the cookie signature is valid, otherwise null.
 */
export async function verifySession(value: string): Promise<number | null> {
  const dotIndex = value.indexOf(".");
  if (dotIndex === -1) return null;

  const idStr = value.slice(0, dotIndex);
  const sigB64 = value.slice(dotIndex + 1);
  const userId = parseInt(idStr, 10);
  if (isNaN(userId) || userId <= 0) return null;

  try {
    const key = await getKey();
    const payload = new TextEncoder().encode(idStr);
    const sig = Buffer.from(sigB64, "base64url");
    const valid = await crypto.subtle.verify("HMAC", key, sig, payload);
    return valid ? userId : null;
  } catch {
    return null;
  }
}
