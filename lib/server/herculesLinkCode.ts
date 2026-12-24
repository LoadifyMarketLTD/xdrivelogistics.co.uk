import { createHash, randomBytes } from 'node:crypto';

/**
 * One-time codes that let a signed-in XDrive user link their own account to a
 * Hercules console sign-in. 12 characters from a 32-symbol alphabet (60 bits),
 * single use, short-lived, and stored only as a SHA-256 hash.
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid misreads
const CODE_LENGTH = 12;
export const LINK_CODE_TTL_MS = 10 * 60 * 1000;

export function generateLinkCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let raw = '';
  // 256 is a multiple of 32, so masking is unbiased.
  for (const byte of bytes) raw += ALPHABET[byte & 31];
  return raw.match(/.{4}/g)!.join('-');
}

/** Canonical form (no separators, upper case) or null when malformed. */
export function normalizeLinkCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.toUpperCase().replace(/[\s-]/g, '');
  if (raw.length !== CODE_LENGTH) return null;
  for (const ch of raw) if (!ALPHABET.includes(ch)) return null;
  return raw;
}

export const hashLinkCode = (normalized: string) => createHash('sha256').update(`hercules-link:${normalized}`).digest('hex');
