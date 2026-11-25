// Random identifiers for URLs, tokens and API keys. Uses the Web Crypto RNG available in the
// Convex runtime and Node. Never derive these from Math.random.

/** Lower-case letters and digits without look-alikes (0/o, 1/l/i). */
export const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
/** Upper-case variant for markers people may read aloud or type. */
export const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** URL-safe secret token (default 32 bytes → 43 chars). Store only its hash (crypto.sha256Hex). */
export function randomToken(bytes = 32): string {
  return base64UrlEncode(randomBytes(bytes));
}

/** Unbiased random string over `alphabet` (rejection sampling). */
export function randomCode(length = 8, alphabet = CODE_ALPHABET): string {
  if (alphabet.length < 2 || alphabet.length > 256) throw new Error("Alphabet must have 2–256 characters.");
  const limit = 256 - (256 % alphabet.length);
  let result = "";
  while (result.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < limit) result += alphabet[byte % alphabet.length];
      if (result.length === length) break;
    }
  }
  return result;
}

/** Capture-link URL slug (`/l/<code>`). */
export function captureCode(): string {
  return randomCode(8);
}

/** Short marker placed in a capture link's opening message, e.g. "REF-7KQ2M". */
export function refToken(): string {
  return `REF-${randomCode(5, REF_ALPHABET)}`;
}

/** Finds a `refToken` inside free text (case-insensitive). */
export function findRefToken(text: string): string | null {
  const match = /\bREF-([A-HJ-NP-Z2-9]{5})\b/i.exec(text);
  return match ? `REF-${match[1].toUpperCase()}` : null;
}

export const API_KEY_PREFIX = "ck_live_";

/** New API key (§7.10): the full secret (shown once) and its display prefix ("ck_live_" + 8 characters). */
export function apiKey(): { key: string; prefix: string } {
  const key = `${API_KEY_PREFIX}${randomToken(32)}`;
  return { key, prefix: key.slice(0, API_KEY_PREFIX.length + 8) };
}

/** Signing secret for an outbound webhook endpoint. */
export function webhookSecret(): string {
  return `whsec_${randomToken(32)}`;
}
