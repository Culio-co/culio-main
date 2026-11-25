// Spec K13: provider secrets are encrypted with MESSAGING_ENCRYPTION_KEY (AES-GCM, WebCrypto).
// Hashing and HMAC helpers for tokens, API keys and webhook signatures.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - (normalized.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

/** Reads and validates MESSAGING_ENCRYPTION_KEY (32 bytes, base64). */
export function messagingKey(): string {
  const key = process.env.MESSAGING_ENCRYPTION_KEY;
  if (!key) throw new Error("MESSAGING_ENCRYPTION_KEY is not set.");
  return key;
}

async function aesKey(keyBase64: string) {
  const raw = base64ToBytes(keyBase64);
  if (raw.length !== 32) throw new Error("The encryption key must be 32 bytes, base64 encoded.");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export type EncryptedSecret = { ciphertext: string; iv: string };

/** AES-256-GCM with a fresh 12-byte IV. Both outputs are base64. */
export async function encryptSecret(plaintext: string, keyBase64: string): Promise<EncryptedSecret> {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(keyBase64), encoder.encode(plaintext));
  return { ciphertext: bytesToBase64(new Uint8Array(ciphertext)), iv: bytesToBase64(iv) };
}

/** Throws when the key is wrong or the ciphertext was tampered with. */
export async function decryptSecret(secret: EncryptedSecret, keyBase64: string): Promise<string> {
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(secret.iv) }, await aesKey(keyBase64), base64ToBytes(secret.ciphertext));
  return decoder.decode(plaintext);
}

export async function sha256Hex(input: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(input))));
}

/** Hash stored for invite tokens, API keys and opt-out tokens (never store the token itself). */
export const hashToken = sha256Hex;

async function hmac(secret: string, message: string, hash: "SHA-256" | "SHA-1") {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  return bytesToHex(await hmac(secret, message, "SHA-256"));
}

export async function hmacSha256Base64(secret: string, message: string): Promise<string> {
  return bytesToBase64(await hmac(secret, message, "SHA-256"));
}

/** Some SMS providers still sign with HMAC-SHA1. */
export async function hmacSha1Base64(secret: string, message: string): Promise<string> {
  return bytesToBase64(await hmac(secret, message, "SHA-1"));
}

/** Constant-time comparison for signatures and tokens of equal length. */
export function timingSafeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index++) difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  return difference === 0;
}
