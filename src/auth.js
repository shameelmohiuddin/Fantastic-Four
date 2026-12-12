import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isSupabaseTableReady, supabase } from './supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL ? '/tmp' : path.join(ROOT_DIR, 'data');
const USERS_FILE = path.join(DATA_DIR, IS_VERCEL ? 'civiclens-users.json' : 'users.json');
const AUTH_SECRET = process.env.AUTH_SECRET || 'civiclens-hackathon-dev-secret-2026';

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [salt, keyHex] = (stored || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

// One hardcoded dummy account for instant demo testing
const DUMMY_USER = {
  id: 'usr_demo',
  name: 'Demo Resident',
  email: 'demo@civiclens.local',
  password_hash: hashPassword('demo123', 'civiclens_demo_salt'),
  created_at: '2026-12-12T00:00:00.000Z',
};

function ensureUsersFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify([DUMMY_USER], null, 2), 'utf8');
  }
}

function readLocalUsers() {
  ensureUsersFile();
  try {
    const list = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    if (!list.some((u) => u.email === DUMMY_USER.email)) {
      list.unshift(DUMMY_USER);
    }
    return list;
  } catch {
    return [DUMMY_USER];
  }
}

function writeLocalUsers(users) {
  ensureUsersFile();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

export function signToken(payload) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 24 * 3600 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(data).digest('base64url');
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function registerUser({ name, email, password }) {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (name || '').trim();
  if (!cleanName || !cleanEmail || !password || password.length < 4) {
    throw new Error('Name, valid email, and password (min 4 chars) are required.');
  }

  const newUser = {
    id: `usr_${Date.now().toString(36)}`,
    name: cleanName,
    email: cleanEmail,
    password_hash: hashPassword(password),
    created_at: new Date().toISOString(),
  };

  if (await isSupabaseTableReady('users')) {
    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();
    if (existing || cleanEmail === DUMMY_USER.email) {
      throw new Error('An account with this email already exists.');
    }
    const { error } = await supabase.from('users').insert(newUser);
    if (error) throw new Error(error.message);
  } else {
    const users = readLocalUsers();
    if (users.some((u) => u.email === cleanEmail)) {
      throw new Error('An account with this email already exists.');
    }
    users.push(newUser);
    writeLocalUsers(users);
  }

  const publicUser = { id: newUser.id, name: newUser.name, email: newUser.email, mode: 'user' };
  return { user: publicUser, token: signToken(publicUser) };
}

export async function loginUser({ email, password }) {
  const cleanEmail = (email || '').trim().toLowerCase();

  let found = null;
  if (cleanEmail === DUMMY_USER.email) {
    found = DUMMY_USER;
  } else if (await isSupabaseTableReady('users')) {
    const { data } = await supabase
      .from('users')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();
    found = data;
  } else {
    found = readLocalUsers().find((u) => u.email === cleanEmail);
  }

  if (!found || !verifyPassword(password || '', found.password_hash || found.passwordHash)) {
    throw new Error('Invalid email or password.');
  }
  const publicUser = { id: found.id, name: found.name, email: found.email, mode: 'user' };
  return { user: publicUser, token: signToken(publicUser) };
}

export function authMiddleware(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  req.user = verifyToken(token);
  next();
}
