import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function resolveSafeUploadPath(baseDir: string, filename: string): string {
  const resolvedBase = path.resolve(baseDir);
  const sanitized = path.basename(filename);
  const resolvedTarget = path.resolve(resolvedBase, sanitized);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolvedTarget;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleanIp = ip.replace(/^\[|\]$/g, '').toLowerCase();

  if (cleanIp.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(cleanIp.slice(7));
  }

  if (net.isIPv4(cleanIp)) {
    const parts = cleanIp.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
    if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark 198.18.0.0/15
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(cleanIp)) {
    if (cleanIp === '::' || cleanIp === '::1') return true;
    if (cleanIp.startsWith('fe80:') || cleanIp.startsWith('fe9') || cleanIp.startsWith('fea') || cleanIp.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) {
      return true; // Unique local fc00::/7
    }
    if (cleanIp.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export interface ValidatedUrlResult {
  valid: boolean;
  error?: string;
  parsed?: URL;
  normalizedUrl?: string;
  hostname?: string;
  resolvedIps?: string[];
  dnsStatus?: 'resolved' | 'unresolved';
}

export async function validateAndResolveExternalUrl(rawInput: string): Promise<ValidatedUrlResult> {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { valid: false, error: 'URL must be between 1 and 2048 characters.' };
  }

  if (/[\s<>"{}|\\^`]/.test(trimmed)) {
    return { valid: false, error: 'URL contains invalid whitespace or unsafe characters.' };
  }

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    if (candidate.includes('.') && !candidate.startsWith('javascript:') && !candidate.startsWith('data:')) {
      candidate = `https://${candidate}`;
    } else {
      return { valid: false, error: 'URL must start with http:// or https://.' };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, error: 'The provided string is not a valid URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// URLs can be analyzed.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname.length > 253) {
    return { valid: false, error: 'URL hostname is missing or exceeds maximum length.' };
  }

  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    return { valid: false, error: 'Localhost and internal network hostnames are blocked for security.' };
  }

  if (net.isIP(hostname.replace(/^\[|\]$/g, ''))) {
    if (isPrivateOrReservedIp(hostname)) {
      return { valid: false, error: 'Private, loopback, or reserved IP addresses are blocked for security.' };
    }
    return {
      valid: true,
      parsed,
      normalizedUrl: parsed.href,
      hostname,
      resolvedIps: [hostname.replace(/^\[|\]$/g, '')],
      dnsStatus: 'resolved',
    };
  }

  if (!hostname.includes('.')) {
    return { valid: false, error: 'Hostname must include a valid domain extension.' };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    const ips = records.map((r) => r.address);
    if (ips.some((ip) => isPrivateOrReservedIp(ip))) {
      return { valid: false, error: 'Domain resolves to a private or restricted IP address.' };
    }
    return {
      valid: true,
      parsed,
      normalizedUrl: parsed.href,
      hostname,
      resolvedIps: ips,
      dnsStatus: 'resolved',
    };
  } catch {
    // Domain may not resolve (e.g., typo-squatted or taken down), still safe to perform passive/reputation checks
    return {
      valid: true,
      parsed,
      normalizedUrl: parsed.href,
      hostname,
      resolvedIps: [],
      dnsStatus: 'unresolved',
    };
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

export function createRateLimiter(options: { windowMs: number; max: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);

    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.max) {
      const retryAfterSec = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    existing.count += 1;
    next();
  };
}

export function sanitizeSingleLine(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

export function sanitizeMultiline(value: unknown, maxLen = 8000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}
