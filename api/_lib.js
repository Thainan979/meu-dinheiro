import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL não configurada nas variáveis de ambiente da Vercel');
}
export const sql = neon(process.env.DATABASE_URL || 'postgres://invalid');

let ready = null;
export function ensureTables() {
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS md_users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        pass TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS md_sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES md_users(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL)`;
      await sql`CREATE TABLE IF NOT EXISTS md_docs (
        user_id INTEGER NOT NULL REFERENCES md_users(id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        body JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, id))`;
      await sql`CREATE TABLE IF NOT EXISTS md_invites (
        code TEXT PRIMARY KEY,
        created_by INTEGER NOT NULL REFERENCES md_users(id) ON DELETE CASCADE,
        note TEXT,
        used_by INTEGER REFERENCES md_users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        used_at TIMESTAMPTZ)`;
    })().catch(e => { ready = null; throw e; });
  }
  return ready;
}

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
export function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}
export const newToken = () => crypto.randomBytes(32).toString('hex');

export async function userFromReq(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const rows = await sql`SELECT u.id, u.username FROM md_sessions s JOIN md_users u ON u.id = s.user_id
    WHERE s.token = ${token} AND s.expires_at > now()`;
  return rows[0] ? { ...rows[0], token } : null;
}

// O dono do app é a primeira conta criada.
export async function isOwner(userId) {
  const [row] = await sql`SELECT min(id) AS id FROM md_users`;
  return !!row && row.id === userId;
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newInviteCode = () => Array.from(crypto.randomBytes(8), b => ALPHA[b % ALPHA.length]).join('');

export function send(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}
