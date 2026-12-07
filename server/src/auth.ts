import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getSiteConfig } from './db.js';

const RAW_JWT_SECRET = process.env.JWT_SECRET || '';
if (
  process.env.NODE_ENV === 'production' &&
  (!RAW_JWT_SECRET || RAW_JWT_SECRET === 'fidar-dev-secret-change-in-prod' || RAW_JWT_SECRET === 'change-me-in-env')
) {
  throw new Error('JWT_SECRET must be set to a strong random value in production');
}
const JWT_SECRET = RAW_JWT_SECRET || 'fidar-dev-secret-change-in-prod';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthPayload {
  email: string;
  displayName: string;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = 4 - (input.length % 4);
  const padded = input + (pad < 4 ? '='.repeat(pad) : '');
  return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

export function signToken(email: string): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AuthPayload = {
    email,
    displayName: email.split('@')[0],
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest(),
  );
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): AuthPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest(),
  );
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(base64UrlDecode(body)) as AuthPayload;
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function isAdminEmailAllowed(email: string): boolean {
  const normalized = email.toLowerCase().trim();
  const config = getSiteConfig();
  const envEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const allowed = new Set([
    ...(config.adminEmails || []).map((e: string) => e.toLowerCase().trim()),
    ...envEmails,
  ]);
  return allowed.has(normalized);
}

export function verifyAdminPassword(password: string): boolean {
  const configuredPassword = process.env.ADMIN_PASSWORD || 'FidarAdmin2026!';
  const pwBuf = Buffer.from(password);
  const cfgBuf = Buffer.from(configuredPassword);
  if (pwBuf.length === cfgBuf.length && crypto.timingSafeEqual(pwBuf, cfgBuf)) {
    return true;
  }

  // Also allow matching against site_config.adminPinHash (SHA-256 hex) if set
  const config = getSiteConfig();
  if (config.adminPinHash) {
    const hash = crypto.createHash('sha256').update(password.trim()).digest('hex');
    if (hash === config.adminPinHash) return true;
  }
  return false;
}

export interface AuthenticatedRequest extends Request {
  adminUser?: AuthPayload;
}

export function getOptionalAdmin(req: Request): AuthPayload | null {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload || !isAdminEmailAllowed(payload.email)) return null;
  return payload;
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const payload = getOptionalAdmin(req);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.adminUser = payload;
  next();
}
