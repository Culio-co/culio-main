// SMS segment counting (spec §5.6 `smsSegments`). GSM-7 basic set characters count 1 septet,
// extension-table characters 2; anything else forces UCS-2, where length is UTF-16 code units.

const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
  "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\\[~]|€\f";

const basic = new Set(GSM_BASIC);
const extended = new Set(GSM_EXTENDED);

export type SmsEncoding = "GSM-7" | "UCS-2";
export type SmsSegments = { encoding: SmsEncoding; length: number; segments: number };

export const SMS_LIMITS = {
  "GSM-7": { single: 160, multi: 153 },
  "UCS-2": { single: 70, multi: 67 },
} as const;

export function isGsm7(body: string): boolean {
  for (const char of body) if (!basic.has(char) && !extended.has(char)) return false;
  return true;
}

/** Encoding, billable length (septets or UTF-16 units) and number of segments. Empty body → 0 segments. */
export function smsSegments(body: string): SmsSegments {
  if (isGsm7(body)) {
    let length = 0;
    let segments = body ? 1 : 0;
    let used = 0;
    const limit = SMS_LIMITS["GSM-7"];
    for (const char of body) length += extended.has(char) ? 2 : 1;
    if (length > limit.single) {
      // An escape sequence is never split across two segments.
      segments = 1;
      for (const char of body) {
        const size = extended.has(char) ? 2 : 1;
        if (used + size > limit.multi) {
          segments += 1;
          used = 0;
        }
        used += size;
      }
    }
    return { encoding: "GSM-7", length, segments };
  }
  const limit = SMS_LIMITS["UCS-2"];
  const length = body.length;
  if (length <= limit.single) return { encoding: "UCS-2", length, segments: 1 };
  // A surrogate pair is never split across two segments.
  let segments = 1;
  let used = 0;
  for (const char of body) {
    const size = char.length;
    if (used + size > limit.multi) {
      segments += 1;
      used = 0;
    }
    used += size;
  }
  return { encoding: "UCS-2", length, segments };
}

/** Characters left before the next segment boundary (for the composer counter). */
export function smsRemaining(body: string): number {
  const { encoding, length, segments } = smsSegments(body);
  const limit = SMS_LIMITS[encoding];
  if (segments <= 1) return limit.single - length;
  return segments * limit.multi - length;
}
