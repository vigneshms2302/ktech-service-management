import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { config, validateConfig } from './config.ts';
import { initializeMultiTenantSchema } from './db/database.ts';
import { seedInitialPlatform } from './db/seed.ts';
import { authRouter } from './routes/auth.ts';
import { adminRouter } from './routes/admin.ts';
import { jobsRouter } from './routes/jobs.ts';
import { customersRouter } from './routes/customers.ts';
import { billingRouter } from './routes/billing.ts';
import { inventoryRouter } from './routes/inventory.ts';
import { publicRouter } from './routes/public.ts';
import { reportsRouter } from './routes/reports.ts';
import { subscriptionRouter } from './routes/subscription.ts';
import { devicesRouter } from './routes/devices.ts';
import { shopsRouter } from './routes/shops.ts';
import { searchRouter } from './routes/search.ts';

export const app = express();
app.set('trust proxy', 1);

// ── Serverless Path Normalizer (Restores original route from Vercel rewrites) ──
app.use((req, _res, next) => {
  const urlObj = new URL(req.url, 'http://localhost');
  const queryPath = urlObj.searchParams.get('__path');
  if (queryPath && (queryPath.startsWith('/api') || queryPath.startsWith('/storage'))) {
    urlObj.searchParams.delete('__path');
    const qs = urlObj.searchParams.toString();
    req.url = `${queryPath}${qs ? `?${qs}` : ''}`;
  } else {
    const vercelPath = req.headers['x-matched-path'] || req.headers['x-vercel-matched-path'];
    if (typeof vercelPath === 'string' && vercelPath.startsWith('/api') && req.url === '/api') {
      req.url = vercelPath;
    }
  }
  next();
});

// ── Security Headers ──────────────────────────────────────────────
app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: false, // Handled by frontend reverse proxy / CDN
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    frameguard: { action: 'deny' },
    noSniff: true,
    xssFilter: true,
  })
);

// ── CORS Origin Allowlist ─────────────────────────────────────────
export function isOriginAllowed(origin: string | undefined, nodeEnv: string, allowedOrigins: string[]): boolean {
  if (!origin || origin === 'null' || origin === 'file://') return true;
  if (nodeEnv !== 'production') return true;
  if (allowedOrigins.includes(origin)) return true;
  // Automatically permit all Vercel deployment and preview URLs
  if (/^https:\/\/[a-zA-Z0-9_\-.]+\.vercel\.app$/.test(origin)) return true;
  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin, config.NODE_ENV, config.ALLOWED_ORIGINS)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS error: Origin ${origin} not permitted`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

// ── Body Parsers ──────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Rate Limiting ─────────────────────────────────────────────────
// Global API limiter: 500 requests per 15 min per IP
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  statusCode: 429,
  message: { success: false, error: 'Too many requests. Please slow down.' },
});
app.use('/api', globalLimiter);

// Auth limiter: 20 requests per 15 min per IP (Brute-force protection)
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  statusCode: 429,
  message: { success: false, error: 'Too many authentication attempts. Please wait 15 minutes.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/pin', authLimiter);

// Password reset limiter: 25 requests per 15 min per IP
export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  statusCode: 429,
  message: { success: false, error: 'Too many password reset attempts. Please wait 15 minutes and try again.' },
});
app.use('/api/auth/forgot-password', passwordResetLimiter);
app.use('/api/auth/reset-password', passwordResetLimiter);

// Public tracking limiter: 60 requests per 15 min per IP
export const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  statusCode: 429,
  message: { success: false, error: 'Too many tracking requests. Please wait a few minutes.' },
});
app.use('/api/public/track', publicLimiter);

import { storageRouter } from './routes/storage.ts';
import { getClient } from './db/database.ts';
import { getStorageProvider } from './storage/storageAdapter.ts';

// ── Static Files ──────────────────────────────────────────────────
app.use('/storage', express.static(path.join(process.cwd(), 'storage')));

// ── Guard against unconfigured database in Serverless ─────────────
app.use((req, res, next) => {
  if (
    req.path === '/api/health' ||
    req.path === '/health' ||
    req.path === '/api/health/' ||
    req.path === '/health/'
  ) {
    return next();
  }
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (isServerless && (!process.env.DATABASE_URL || process.env.DATABASE_URL.trim() === '')) {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/auth') ||
      req.path.startsWith('/jobs') ||
      req.path.startsWith('/customers')
    ) {
      return res.status(503).json({
        success: false,
        error: 'Cloud database not configured yet. Please configure DATABASE_URL and DATABASE_AUTH_TOKEN in Vercel Project Settings > Environment Variables.',
      });
    }
  }
  next();
});

// ── Auto-Bootstrap Schema on First Cloud Request ──────────────────
let schemaInitialized = false;
let schemaInitPromise: Promise<void> | null = null;

export async function ensureSchemaReady(): Promise<void> {
  if (schemaInitialized) return;
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      try {
        const dbUrl = process.env.DATABASE_URL;
        if (!dbUrl || dbUrl.trim() === '') return;
        console.log('[Schema] Ensuring SaaS multi-tenant schema & seed data...');
        await initializeMultiTenantSchema();
        await seedInitialPlatform();
        schemaInitialized = true;
        console.log('[Schema] Multi-tenant schema and seed ready.');
      } catch (err) {
        console.error('[Schema Bootstrap Error]', err);
      } finally {
        schemaInitPromise = null;
      }
    })();
  }
  return schemaInitPromise;
}

app.use(async (_req, _res, next) => {
  if (!schemaInitialized && process.env.DATABASE_URL) {
    await ensureSchemaReady();
  }
  next();
});

// Explicit bootstrap trigger endpoint
app.get(['/api/bootstrap', '/bootstrap'], async (_req, res) => {
  try {
    schemaInitialized = false;
    await ensureSchemaReady();
    res.json({ success: true, message: 'Database schema and seed initialized.' });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// ── API Routes (Dual-compatible with /api prefix and direct / prefix) ─
app.use(['/api/auth', '/auth'], authRouter);
app.use(['/api/admin', '/admin'], adminRouter);
app.use(['/api/jobs', '/jobs'], jobsRouter);
app.use(['/api/customers', '/customers'], customersRouter);
app.use(['/api/billing', '/billing'], billingRouter);
app.use(['/api/inventory', '/inventory'], inventoryRouter);
app.use(['/api/reports', '/reports'], reportsRouter);
app.use(['/api/public', '/public'], publicRouter);
app.use(['/api/subscription', '/subscription'], subscriptionRouter);
app.use(['/api/devices', '/devices'], devicesRouter);
app.use(['/api/shops', '/shops'], shopsRouter);
app.use(['/api/storage', '/storage'], storageRouter);
app.use(['/api/search', '/search'], searchRouter);

// ── Direct Desktop App Download Shortcuts ─────────────────────────
app.get(['/api/download/desktop', '/download/desktop', '/download/app', '/download'], (_req, res) => {
  res.redirect('/api/public/download/desktop');
});

// ── Health Check (Dual-compatible with /api/health and /health) ──
app.get(['/api/health', '/health'], async (_req, res) => {
  try {
    const isDbConfigured = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== '');
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

    const storageProvider = getStorageProvider();
    const storageHealthy = await storageProvider.isHealthy();

    if (isServerless && !isDbConfigured) {
      return res.status(200).json({
        status: 'READY_AWAITING_DB',
        service: 'K-Connect Cloud SaaS Engine',
        version: process.env.npm_package_version || '2.0.0',
        environment: config.NODE_ENV,
        timestamp: new Date().toISOString(),
        message: 'K-Connect Cloud backend is live on Vercel! Database is awaiting configuration in Vercel settings.',
        dependencies: {
          database: {
            status: 'NOT_CONFIGURED',
            provider: 'NONE',
            instructions: 'Please configure DATABASE_URL (Turso) and DATABASE_AUTH_TOKEN in Vercel Project Settings > Environment Variables.',
          },
          storage: {
            status: storageHealthy ? 'CONNECTED' : 'LOCAL_FALLBACK',
            provider: storageProvider.name,
          },
        },
      });
    }

    const client = getClient();
    const dbStart = Date.now();
    await client.execute('SELECT 1 as ping;');
    const dbLatencyMs = Date.now() - dbStart;

    const dbUrl = process.env.DATABASE_URL || '';
    const isTursoCloud = dbUrl.startsWith('libsql:') || dbUrl.includes('.turso.io');
    const dbProvider = isTursoCloud
      ? 'TURSO_LIBSQL_CLOUD'
      : dbUrl
      ? 'REMOTE_DATABASE'
      : (process.env.NODE_ENV === 'production' ? 'EPHEMERAL_LOCAL_SQLITE' : 'LOCAL_SQLITE');

    res.json({
      status: 'HEALTHY',
      service: 'K-Connect Cloud SaaS Engine',
      version: process.env.npm_package_version || '2.0.0',
      environment: config.NODE_ENV,
      timestamp: new Date().toISOString(),
      dependencies: {
        database: {
          status: 'CONNECTED',
          provider: dbProvider,
          latencyMs: dbLatencyMs,
        },
        storage: {
          status: storageHealthy ? 'CONNECTED' : 'DEGRADED',
          provider: storageProvider.name,
        },
      },
    });
  } catch (err: unknown) {
    res.status(503).json({
      status: 'UNHEALTHY',
      service: 'K-Connect Cloud SaaS Engine',
      environment: config.NODE_ENV,
      timestamp: new Date().toISOString(),
      error: (err as Error).message,
    });
  }
});

// ── 404 Handler for Unknown API Routes ────────────────────────────
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, error: 'API endpoint not found.' });
});

// ── Global Error Handler ──────────────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err.message && err.message.startsWith('CORS error:')) {
    res.status(403).json({ success: false, error: err.message });
    return;
  }
  console.error('[Server Error]', err.message);
  res.status(500).json({ success: false, error: 'Internal server error.' });
});

// ── Startup ───────────────────────────────────────────────────────
export async function startServer(): Promise<void> {
  try {
    // Validate required configuration (throws in production if invalid)
    validateConfig();

    console.log('[K-Connect] Initializing Multi-Tenant SaaS Database...');
    await initializeMultiTenantSchema();
    await seedInitialPlatform();
    console.log('[K-Connect] Database ready.');

    if (process.env.NODE_ENV !== 'test') {
      app.listen(config.PORT, () => {
        console.log(`\n${'═'.repeat(54)}`);
        console.log(`  🚀 K-Connect SaaS API   → http://localhost:${config.PORT}`);
        console.log(`  📡 Health Check          → http://localhost:${config.PORT}/api/health`);
        console.log(`  🛡️  Super-Admin           → ${process.env.SUPERADMIN_USERNAME || 'superadmin'}`);
        console.log(`  🏬 Demo Shop (ktech)     → admin / admin123`);
        console.log(`${'═'.repeat(54)}\n`);
      });
    }
  } catch (err) {
    console.error('[K-Connect] Startup failed:', err);
    if (process.env.NODE_ENV !== 'test') {
      process.exit(1);
    }
    throw err;
  }
}

// Only auto-listen if server/index.ts is executed directly as main module
const isDirectServerEntry = Boolean(
  process.argv[1] &&
  (process.argv[1].endsWith('server/index.ts') || process.argv[1].endsWith('server\\index.ts'))
);

if (isDirectServerEntry && process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  startServer();
}
