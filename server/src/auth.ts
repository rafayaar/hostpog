import { createHmac, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.js';
import { one } from './db.js';

const scrypt = promisify(_scrypt) as (pw: string, salt: string, len: number) => Promise<Buffer>;

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [, salt, hex] = stored.split('$');
  if (!salt || !hex) return false;
  const key = await scrypt(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  return expected.length === key.length && timingSafeEqual(expected, key);
}

const TOKEN_TTL = 1000 * 60 * 60 * 24 * 30;

function sign(payload: string) {
  return createHmac('sha256', config.secretKey).update(payload).digest('base64url');
}

export function createToken(userId: string) {
  const payload = `${userId}.${Date.now() + TOKEN_TTL}`;
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = sign(`${userId}.${exp}`);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
}

export const COOKIE = 'hostpog_session';

export function setSessionCookie(req: FastifyRequest, reply: FastifyReply, userId: string) {
  const secure =
    config.cookieSecure === 'true' ||
    (config.cookieSecure === 'auto' && (req.protocol === 'https' || req.headers['x-forwarded-proto'] === 'https'));
  reply.setCookie(COOKIE, createToken(userId), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: TOKEN_TTL / 1000,
  });
}

export type User = { id: string; email: string; name: string; avatar_url: string | null; role: string; created_at: string };

export async function userFromRequest(req: FastifyRequest): Promise<User | null> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : req.cookies[COOKIE];
  const id = readToken(token);
  if (!id) return null;
  return one<User>('select id, email, name, avatar_url, role, created_at from users where id = $1', [id]);
}

declare module 'fastify' {
  interface FastifyRequest {
    user: User;
  }
}

export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const user = await userFromRequest(req);
  if (!user) return reply.code(401).send({ error: 'Not signed in' });
  req.user = user;
}

export function newPublicKey() {
  return 'pk_' + randomBytes(12).toString('base64url');
}
