import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { db, getSiteConfig } from './db.js';
import {
  AuthenticatedRequest,
  getOptionalAdmin,
  isAdminEmailAllowed,
  requireAdmin,
  signToken,
  verifyAdminPassword,
  verifyToken,
} from './auth.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.set('trust proxy', 1);

const allowedOrigins = new Set(
  (process.env.CORS_ORIGIN || 'https://fidarbs.at,https://www.fidarbs.at,http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '10mb' }));

function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please try again later.' });
      return;
    }
    entry.count += 1;
    next();
  };
}

const loginLimiter = createRateLimiter(10, 15 * 60 * 1000);
const consultationLimiter = createRateLimiter(20, 60 * 60 * 1000);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Auth routes
app.post('/api/auth/login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const normalizedEmail = email.toLowerCase().trim();
  if (!isAdminEmailAllowed(normalizedEmail)) {
    res.status(403).json({ error: `Access Denied: (${normalizedEmail}) is not authorized as an Admin.` });
    return;
  }

  if (!verifyAdminPassword(password)) {
    res.status(401).json({ error: 'Invalid password' });
    return;
  }

  const token = signToken(normalizedEmail);
  res.json({
    token,
    user: {
      email: normalizedEmail,
      displayName: normalizedEmail.split('@')[0],
      photoURL: null,
    },
  });
});

app.get('/api/auth/me', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.json({ user: null });
    return;
  }
  const payload = verifyToken(token);
  if (!payload || !isAdminEmailAllowed(payload.email)) {
    res.json({ user: null });
    return;
  }
  res.json({
    user: {
      email: payload.email,
      displayName: payload.displayName,
      photoURL: null,
    },
  });
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ ok: true });
});

// Products
app.get('/api/products', (_req, res) => {
  const rows = db.prepare('SELECT id, data FROM products ORDER BY updated_at DESC').all() as Array<{ id: string; data: string }>;
  const items = rows.map((r) => ({ ...JSON.parse(r.data), id: r.id }));
  res.json(items);
});

app.post('/api/products', requireAdmin, (req: AuthenticatedRequest, res) => {
  const item = req.body || {};
  const id = (typeof item.id === 'string' && item.id.trim()) ? item.id.trim() : `prod_${Date.now()}`;
  const now = Date.now();
  const payload = {
    ...item,
    id,
    createdAt: item.createdAt || now,
    updatedAt: now,
  };
  db.prepare(`
    INSERT INTO products (id, data, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).run(id, JSON.stringify(payload), now);
  res.json({ id });
});

app.delete('/api/products/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Categories
app.get('/api/categories', (_req, res) => {
  const rows = db.prepare('SELECT id, data FROM categories ORDER BY updated_at ASC').all() as Array<{ id: string; data: string }>;
  const items = rows.map((r) => ({ ...JSON.parse(r.data), id: r.id }));
  res.json(items);
});

app.post('/api/categories', requireAdmin, (req, res) => {
  const cat = req.body || {};
  const id = (typeof cat.id === 'string' && cat.id.trim()) ? cat.id.trim() : `cat_${Date.now()}`;
  const now = Date.now();
  const payload = {
    id,
    nameEn: cat.nameEn || cat.en || '',
    nameDe: cat.nameDe || cat.de || cat.nameEn || '',
    icon: cat.icon || 'Globe',
    sourceCollection: 'categories',
  };
  db.prepare(`
    INSERT INTO categories (id, data, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).run(id, JSON.stringify(payload), now);
  res.json({ id });
});

app.delete('/api/categories/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Site Config
app.get('/api/site-config', (req, res) => {
  const config = getSiteConfig();
  const isAdmin = Boolean(getOptionalAdmin(req));
  const { adminPinHash: _pin, adminEmails, ...publicConfig } = config;
  res.json({
    ...publicConfig,
    ...(isAdmin ? { adminEmails } : {}),
    adminPinHash: '',
  });
});

app.put('/api/site-config', requireAdmin, (req, res) => {
  const existing = getSiteConfig();
  const incoming = req.body || {};
  const merged = {
    ...incoming,
    adminPinHash: incoming.adminPinHash || existing.adminPinHash || '',
  };
  db.prepare(`
    INSERT INTO site_config (key, data)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET data = excluded.data
  `).run('general', JSON.stringify(merged));
  res.json({ ok: true });
});

// Consultations
app.post('/api/consultations', consultationLimiter, (req, res) => {
  const raw = req.body || {};
  const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const email = str(raw.email, 200);
  const phone = str(raw.phone, 50);
  const name = str(raw.name, 150);
  const message = str(raw.message, 4000);
  if (!name || (!email && !phone)) {
    res.status(400).json({ error: 'Name and either email or phone are required' });
    return;
  }
  const id = `cons_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  const record = {
    ...raw,
    name,
    email,
    phone,
    company: str(raw.company, 200),
    subject: str(raw.subject, 200),
    productTitle: str(raw.productTitle, 200),
    message,
    id,
    status: 'pending',
    createdAt,
  };
  db.prepare('INSERT INTO consultations (id, data, created_at) VALUES (?, ?, ?)').run(
    id,
    JSON.stringify(record),
    createdAt,
  );
  res.status(201).json({ id });
});

app.get('/api/consultations', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT id, data FROM consultations ORDER BY created_at DESC LIMIT 50').all() as Array<{ id: string; data: string }>;
  res.json(rows.map((r) => ({ ...JSON.parse(r.data), id: r.id })));
});

app.patch('/api/consultations/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const row = db.prepare('SELECT data FROM consultations WHERE id = ?').get(id) as { data: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Consultation not found' });
    return;
  }
  const updated = { ...JSON.parse(row.data), status };
  db.prepare('UPDATE consultations SET data = ? WHERE id = ?').run(JSON.stringify(updated), id);
  res.json({ ok: true });
});

app.delete('/api/consultations/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM consultations WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Analytics
app.post('/api/analytics/pageview', (req, res) => {
  const lang = req.body?.lang === 'de' ? 'de' : 'en';
  const todayStr = new Date().toISOString().split('T')[0];
  const monthStr = todayStr.substring(0, 7);

  const row = db.prepare('SELECT data FROM analytics WHERE key = ?').get('stats') as { data: string } | undefined;
  let stats = row
    ? JSON.parse(row.data)
    : {
        totalVisits: 0,
        todayVisits: 0,
        monthVisits: 0,
        lastVisitedDate: todayStr,
        lastVisitedMonth: monthStr,
        visitsByLang: { en: 0, de: 0 },
      };

  const isNewDay = stats.lastVisitedDate !== todayStr;
  const isNewMonth = stats.lastVisitedMonth !== monthStr;

  stats = {
    totalVisits: (stats.totalVisits || 0) + 1,
    todayVisits: isNewDay ? 1 : (stats.todayVisits || 0) + 1,
    monthVisits: isNewMonth ? 1 : (stats.monthVisits || 0) + 1,
    lastVisitedDate: todayStr,
    lastVisitedMonth: monthStr,
    visitsByLang: {
      en: (stats.visitsByLang?.en || 0) + (lang === 'en' ? 1 : 0),
      de: (stats.visitsByLang?.de || 0) + (lang === 'de' ? 1 : 0),
    },
  };

  db.prepare(`
    INSERT INTO analytics (key, data)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET data = excluded.data
  `).run('stats', JSON.stringify(stats));

  res.json({ ok: true });
});

app.get('/api/analytics/stats', requireAdmin, (_req, res) => {
  const row = db.prepare('SELECT data FROM analytics WHERE key = ?').get('stats') as { data: string } | undefined;
  if (!row) {
    res.json({
      totalVisits: 0,
      todayVisits: 0,
      monthVisits: 0,
      lastVisitedDate: '',
      lastVisitedMonth: '',
      visitsByLang: { en: 0, de: 0 },
    });
    return;
  }
  res.json(JSON.parse(row.data));
});

app.listen(PORT, '0.0.0.0', () => {
  // Ensure default site config exists on startup
  getSiteConfig();
  console.log(`fidar-api listening on http://0.0.0.0:${PORT}`);
});
