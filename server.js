import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import { z } from 'zod';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.PORT || 8787);
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 40 || JWT_SECRET.includes('REPLACE_')) {
  throw new Error('Set JWT_SECRET to a random secret of at least 40 characters in .env');
}

const dbFile = resolve(process.env.DB_FILE || './data/thien-menh.sqlite');
mkdirSync(dirname(dbFile), { recursive: true });
const db = new Database(dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec([
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS characters (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, data_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE INDEX IF NOT EXISTS idx_characters_user ON characters(user_id, created_at)'
].join('\n'));

const app = express();
app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
    imgSrc: ["'self'", 'data:', 'blob:'],
    connectSrc: ["'self'", 'https://cdn.jsdelivr.net'],
    mediaSrc: ["'self'", 'blob:'],
    workerSrc: ["'self'", 'blob:']
  } }
}));

const origins = (process.env.CORS_ORIGINS || 'http://localhost:8787')
  .split(',').map(value => value.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || origins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed'));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '32kb' }));
app.use(express.static(resolve(process.cwd(), 'public'), {
  index: 'index.html',
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0
}));
app.use(rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false
}));

const authLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Quá nhiều lần thử. Vui lòng thử lại sau.' }
});

const registerSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/),
  password: z.string().min(10).max(128)
});
const characterSchema = z.object({
  name: z.string().trim().min(2).max(18),
  gender: z.enum(['male', 'female']),
  hair: z.enum(['long', 'ponytail', 'crown', 'bob', 'braid']),
  hairColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  robeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  trimColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  skinTone: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bodyBuild: z.enum(['slim', 'balanced', 'athletic']),
  faceShape: z.enum(['oval', 'sharp', 'soft', 'regal']),
  outfit: z.enum(['sect', 'battle', 'immortal', 'shadow']),
  motionStyle: z.enum(['sword', 'grace', 'heavy'])
});

function issueToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username },
    JWT_SECRET,
    { expiresIn: '7d', issuer: 'thien-menh' }
  );
}

function requireAuth(req, res, next) {
  const value = req.get('authorization') || '';
  const token = value.startsWith('Bearer ') ? value.slice(7) : '';
  try {
    if (!token) throw new Error('Missing token');
    req.user = jwt.verify(token, JWT_SECRET, { issuer: 'thien-menh' });
    return next();
  } catch {
    return res.status(401).json({ error: 'Phiên đăng nhập hết hạn. Hãy đăng nhập lại.' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'thien-menh-api', version: 1 });
});

app.post('/api/auth/register', authLimit, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Tên tài khoản hoặc mật khẩu không hợp lệ.' });
  }
  const username = parsed.data.username.toLowerCase();
  try {
    const id = randomUUID();
    const hash = await bcrypt.hash(parsed.data.password, 12);
    db.prepare('INSERT INTO users(id, username, password_hash) VALUES(?,?,?)')
      .run(id, username, hash);
    const user = { id, username };
    return res.status(201).json({ token: issueToken(user), user });
  } catch (error) {
    if (String(error.code || '').includes('CONSTRAINT')) {
      return res.status(409).json({ error: 'Tên tài khoản đã được sử dụng.' });
    }
    return res.status(500).json({ error: 'Không thể tạo tài khoản lúc này.' });
  }
});

app.post('/api/auth/login', authLimit, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Thông tin đăng nhập không hợp lệ.' });
  }
  const user = db.prepare(
    'SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE'
  ).get(parsed.data.username);
  if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
    return res.status(401).json({ error: 'Tên tài khoản hoặc mật khẩu không chính xác.' });
  }
  const safeUser = { id: user.id, username: user.username };
  return res.json({ token: issueToken(safeUser), user: safeUser });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = db.prepare(
    'SELECT id, username, created_at FROM users WHERE id = ?'
  ).get(req.user.sub);
  if (!user) return res.status(401).json({ error: 'Tài khoản không còn tồn tại.' });
  return res.json({ user });
});

app.get('/api/characters', requireAuth, (req, res) => {
  const rows = db.prepare(
    'SELECT id, name, data_json, created_at, updated_at FROM characters WHERE user_id = ? ORDER BY created_at'
  ).all(req.user.sub);
  const characters = rows.map(row => ({
    id: row.id,
    ...JSON.parse(row.data_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
  return res.json({ characters });
});

app.post('/api/characters', requireAuth, (req, res) => {
  const parsed = characterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Dữ liệu tạo nhân vật không hợp lệ.' });
  }
  const id = randomUUID();
  const data = parsed.data;
  db.prepare('INSERT INTO characters(id, user_id, name, data_json) VALUES(?,?,?,?)')
    .run(id, req.user.sub, data.name, JSON.stringify(data));
  return res.status(201).json({ character: { id, ...data } });
});

app.put('/api/characters/:id', requireAuth, (req, res) => {
  const parsed = characterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Dữ liệu nhân vật không hợp lệ.' });
  }
  const result = db.prepare(
    'UPDATE characters SET name = ?, data_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?'
  ).run(parsed.data.name, JSON.stringify(parsed.data), req.params.id, req.user.sub);
  if (!result.changes) {
    return res.status(404).json({ error: 'Không tìm thấy nhân vật.' });
  }
  return res.json({ character: { id: req.params.id, ...parsed.data } });
});

app.delete('/api/characters/:id', requireAuth, (req, res) => {
  const result = db.prepare(
    'DELETE FROM characters WHERE id = ? AND user_id = ?'
  ).run(req.params.id, req.user.sub);
  if (!result.changes) {
    return res.status(404).json({ error: 'Không tìm thấy nhân vật.' });
  }
  return res.json({ ok: true });
});

app.use((error, _req, res, _next) => {
  console.error(error.message);
  return res.status(400).json({ error: 'Yêu cầu không hợp lệ.' });
});

app.listen(PORT, () => {
  console.log('THIEN MENH API listening on :' + PORT);
});
