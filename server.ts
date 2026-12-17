import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import {
  deleteCustomerFromSupabase,
  deleteOrderFromSupabase,
  deletePincodeFromSupabase,
  deleteProductFromSupabase,
  getCustomerPasswordHash,
  getFastStore,
  hashPin,
  initSupabaseStore,
  insertOrderToSupabase,
  insertPincodeToSupabase,
  insertProductReviewToSupabase,
  insertProductToSupabase,
  loadStore,
  refreshFromSupabase,
  restoreStoreBackupToSupabase,
  saveSettingsToSupabase,
  updateOrderInSupabase,
  updatePincodeInSupabase,
  updateProductInSupabase,
  upsertCustomerInSupabase,
  verifyPinHash,
} from './src/lib/store-db.ts';
import {
  buildBackupSnapshot,
  validateAndNormalizeBackupPayload,
} from './src/lib/backup-utils.ts';
import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_ESTIMATED_DELIVERY_TIME,
  DEFAULT_REPAIR_BANNER_SETTINGS,
  ORDER_STATUS_STEPS,
  computeProductRatingSummary,
  findServiceablePincode,
  formatDeliveryAvailableMessage,
  getLoyaltyTierInfo,
  normalizeFeaturedProductsLimit,
  normalizePincode,
  normalizeStoreCardDiscountPercent,
  toLightweightProduct,
  type Customer,
  type LoyaltyTierConfig,
  type MainCategory,
  type OfflineSale,
  type Order,
  type OrderFraudAnalysis,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type ProductRatingSummary,
  type ProductReview,
  type RepairPartConfig,
  type RepairPartKey,
  type ServicePincode,
} from './src/types.ts';

function evaluateOrderFraud(
  order: Omit<Order, 'fraudAnalysis'>,
  existingOrders: Order[],
  customers: Customer[],
): OrderFraudAnalysis {
  const reasons: string[] = [];
  let score = 0;

  const addr = order.address.trim();
  const lowerAddr = addr.toLowerCase();
  if (
    addr.length < 10 ||
    /^(test|asdf|qwer|xyz|aaa|123|fake|none|na)/i.test(lowerAddr) ||
    /(.)\1{4,}/.test(lowerAddr)
  ) {
    score += 45;
    reasons.push('Incomplete or suspicious delivery address');
  }

  const sameMobileOrders = existingOrders.filter(
    (o) => o.id !== order.id && o.mobile === order.mobile,
  );
  const recentOpenCodCount = sameMobileOrders.filter(
    (o) =>
      o.paymentMethod === 'COD' &&
      o.status !== 'Delivered' &&
      o.status !== 'Cancelled',
  ).length;
  if (order.paymentMethod === 'COD' && recentOpenCodCount >= 2) {
    score += 35;
    reasons.push(
      `Multiple unfulfilled COD orders (${recentOpenCodCount + 1}) from same mobile`,
    );
  }

  if (
    order.paymentMethod === 'COD' &&
    order.totalAmount >= 12000 &&
    sameMobileOrders.length === 0
  ) {
    score += 25;
    reasons.push('High-value first-time COD order — phone confirmation advised');
  }

  if (order.qrCodeUsed) {
    const qrOwner = customers.find(
      (c) => c.qrId.toUpperCase() === order.qrCodeUsed?.toUpperCase(),
    );
    if (qrOwner && qrOwner.mobile !== order.mobile) {
      score += 35;
      reasons.push(
        `QR Card ${order.qrCodeUsed} belongs to another mobile number`,
      );
    } else if (
      order.subtotal > 0 &&
      order.qrDiscountAmount / order.subtotal > 0.26
    ) {
      score += 40;
      reasons.push('Abnormal QR discount percentage detected');
    }
  }

  const clampedScore = Math.min(100, score);
  const riskLevel: OrderFraudAnalysis['riskLevel'] =
    clampedScore >= 40 ? 'High Risk Alert' : 'Safe';

  if (reasons.length === 0) {
    reasons.push('Verified local pincode & consistent order details');
  }

  return {
    riskLevel,
    score: clampedScore,
    reasons,
    evaluatedAt: new Date().toISOString(),
  };
}

const PORT = 3000;
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function generateUniqueQrId(existingCustomers: Customer[]): string {
  const existingSet = new Set(
    existingCustomers.map((c) => c.qrId.toUpperCase()),
  );
  for (let i = 0; i < 40; i++) {
    const candidate = `RME-${Math.floor(1000 + Math.random() * 9000)}`;
    if (!existingSet.has(candidate)) return candidate;
  }
  return `RME-${Date.now().toString().slice(-4)}`;
}

function generateUniqueReferralCode(existingCustomers: Customer[]): string {
  const existingSet = new Set(
    existingCustomers.map((c) => c.referralCode.toUpperCase()),
  );
  for (let i = 0; i < 40; i++) {
    const candidate = `RAVI${Math.floor(1000 + Math.random() * 9000)}`;
    if (!existingSet.has(candidate)) return candidate;
  }
  return `RAVI${Date.now().toString().slice(-4)}`;
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
];

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableGeminiError(status: number, message: string): boolean {
  if (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|try again/i.test(
    message,
  );
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateGeminiWithFallback(
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  models: string[] = GEMINI_FALLBACK_MODELS,
  maxRetriesPerModel = 3,
): Promise<{ text: string; model: string }> {
  const ai = getGeminiClient();
  let lastError: Error = new Error('Gemini service is temporarily unavailable.');

  for (const model of models) {
    for (let attempt = 0; attempt < maxRetriesPerModel; attempt++) {
      try {
        const response = await ai.models.generateContent({
          ...params,
          model,
        });
        const text = (response.text ?? '').trim();
        if (text) {
          return { text, model };
        }
        lastError = new Error(`Empty response from ${model}`);
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        const status =
          typeof (err as { status?: unknown })?.status === 'number'
            ? (err as { status: number }).status
            : 0;
        lastError = e;
        if (status === 404) {
          break;
        }
        if (
          isRetryableGeminiError(status, e.message) &&
          attempt < maxRetriesPerModel - 1
        ) {
          await sleepMs(350 * (attempt + 1));
          continue;
        }
        break;
      }
    }
  }

  throw lastError;
}

function createPasscodeToken(): string {
  const exp = Date.now() + 1000 * 60 * 5;
  const payload = Buffer.from(
    JSON.stringify({ scope: 'admin-step1', exp }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyPasscodeToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf-8'),
    ) as { scope?: string; exp?: number };
    return (
      parsed.scope === 'admin-step1' &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function createAdminToken(): string {
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf-8'),
    ) as { role?: string; exp?: number };
    return (
      parsed.role === 'admin' &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  next();
}

const sseClients = new Set<Response>();

function broadcastEvent(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

function sanitizeCategory(raw: string): MainCategory {
  const matched = DEFAULT_CATEGORY_TAXONOMY.find(
    (c) => c.category.toLowerCase() === raw.trim().toLowerCase(),
  );
  return matched ? matched.category : 'Accessories';
}

function saveUploadedDataUrl(dataUrl: string, prefix = 'prod'): string {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl,
  );
  if (!match) {
    throw new Error('Invalid image format. Please upload PNG, JPEG, or WebP.');
  }
  const mime = match[1];
  const base64 = match[2];
  const ext =
    mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  const filename = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.resolve(uploadsDir, filename);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(targetPath, Buffer.from(base64, 'base64'));
  return `/uploads/${filename}`;
}

function normalizeServerProductImages(
  rawImages: unknown,
  rawSingleImageUrl: unknown,
): string[] {
  const candidates: string[] = [];
  if (Array.isArray(rawImages)) {
    for (const entry of rawImages) {
      if (typeof entry === 'string' && entry.trim()) {
        candidates.push(entry.trim());
      }
    }
  }
  if (typeof rawSingleImageUrl === 'string' && rawSingleImageUrl.trim()) {
    candidates.push(rawSingleImageUrl.trim());
  }

  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    let resolved = raw;
    if (raw.startsWith('data:image/')) {
      const match =
        /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
          raw,
        );
      if (!match) {
        throw new Error('Invalid image format. Please upload PNG, JPEG, or WebP.');
      }
      // Keep client-compressed data URLs portable across Express & Cloudflare,
      // and persist oversized uploads onto /uploads disk.
      resolved =
        raw.length > 650_000 ? saveUploadedDataUrl(raw, 'prod') : raw;
    }
    if (!seen.has(resolved)) {
      seen.add(resolved);
      deduped.push(resolved);
    }
    if (deduped.length >= 5) break;
  }

  return deduped.length > 0 ? deduped : ['svg:generic'];
}

function normalizeProductColorsInput(rawColors: unknown): string[] {
  const list: string[] = [];
  if (Array.isArray(rawColors)) {
    for (const c of rawColors) {
      if (typeof c === 'string') {
        list.push(...c.split(','));
      }
    }
  } else if (typeof rawColors === 'string') {
    list.push(...rawColors.split(','));
  }

  const seen = new Map<string, string>();
  for (const item of list) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  }
  return Array.from(seen.values());
}

async function startServer() {
  await initSupabaseStore();
  const app = express();

  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  // Direct binary video upload endpoint for 9:16 Repair Reel (up to 50MB)
  app.post(
    '/api/admin/upload-video',
    requireAdminAuth,
    express.raw({
      type: ['video/*', 'application/octet-stream'],
      limit: '50mb',
    }),
    (req, res) => {
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'Please select a valid video file.' });
          return;
        }
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        const headerExt = String(req.headers['x-video-ext'] || '')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        let ext = 'mp4';
        if (headerExt === 'webm' || contentType.includes('webm')) {
          ext = 'webm';
        } else if (headerExt === 'mov' || contentType.includes('quicktime')) {
          ext = 'mov';
        } else if (headerExt === 'm4v' || contentType.includes('m4v')) {
          ext = 'm4v';
        } else if (
          headerExt === 'mp4' ||
          contentType.includes('mp4') ||
          contentType === 'application/octet-stream'
        ) {
          ext = 'mp4';
        } else {
          res.status(400).json({
            error: 'Unsupported video format. Please upload MP4, WebM, or MOV.',
          });
          return;
        }

        const filename = `repair_video_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
        const targetPath = path.resolve(uploadsDir, filename);
        if (!targetPath.startsWith(uploadsDir + path.sep)) {
          res.status(400).json({ error: 'Invalid upload path.' });
          return;
        }
        fs.writeFileSync(targetPath, req.body);
        res.json({ videoUrl: `/uploads/${filename}` });
      } catch (err) {
        console.error('Video upload error:', err);
        res.status(500).json({
          error:
            err instanceof Error ? err.message : 'Failed to save uploaded video.',
        });
      }
    },
  );

  app.use('/api/admin/restore', express.json({ limit: '25mb' }));
  app.use(express.json({ limit: '12mb' }));

  // Real-time SSE stream
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // --- Store Settings & Taxonomy ---
  app.get('/api/settings', async (_req, res) => {
    try {
      const db = await getFastStore();
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      res.json({
        settings: db.settings,
        categoryTaxonomy: db.categoryTaxonomy,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Single-Call Fast Storefront Bootstrap (Lightweight Products + Settings + Pincodes + Rating Summaries) ---
  app.get('/api/storefront', async (_req, res) => {
    try {
      const db = await getFastStore();
      const reviewSummaries: Record<string, ProductRatingSummary> = {};
      for (const p of db.products) {
        const prodReviews = db.reviews.filter((r) => r.productId === p.id);
        if (prodReviews.length > 0) {
          reviewSummaries[p.id] = computeProductRatingSummary(prodReviews);
        }
      }
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      res.json({
        settings: db.settings,
        categoryTaxonomy: db.categoryTaxonomy,
        products: db.products.map(toLightweightProduct),
        reviewSummaries,
        pincodes: db.pincodes,
        deliveryPincodes: db.settings.deliveryPincodes ?? [],
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/pwa-icon', async (req, res) => {
    const sizeParam = String(req.query.size || '512');
    let logoUrl = '';
    try {
      const db = await getFastStore();
      logoUrl = (db.settings.logoUrl || '').trim();
    } catch {
      logoUrl = '';
    }

    const dataMatch = /^data:(image\/(?:png|jpeg|jpg|webp|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      logoUrl,
    );
    if (dataMatch) {
      const rawMime = dataMatch[1].toLowerCase();
      const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      const buf = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.status(200).send(buf);
      return;
    }

    if (
      logoUrl.startsWith('/uploads/') ||
      logoUrl.startsWith('https://') ||
      logoUrl.startsWith('http://')
    ) {
      res.redirect(302, logoUrl);
      return;
    }

    const fallbackPath =
      sizeParam === '180'
        ? '/apple-touch-icon.png'
        : sizeParam === '192'
        ? '/pwa-192x192.png'
        : '/pwa-512x512.png';
    res.redirect(302, fallbackPath);
  });

  app.get('/api/manifest.json', async (_req, res) => {
    let logoUrl = '';
    try {
      const db = await getFastStore();
      logoUrl = (db.settings.logoUrl || '').trim();
    } catch {
      logoUrl = '';
    }

    let logoHash = 'default';
    if (logoUrl) {
      let h = 2166136261;
      for (let i = 0; i < logoUrl.length; i++) {
        h ^= logoUrl.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      logoHash = (h >>> 0).toString(36);
    }

    const dataMatch = /^data:(image\/(?:png|jpeg|jpg|webp|svg\+xml));base64,/i.exec(
      logoUrl,
    );
    const detectedMime = dataMatch
      ? dataMatch[1].toLowerCase() === 'image/jpg'
        ? 'image/jpeg'
        : dataMatch[1].toLowerCase()
      : 'image/png';

    const icons = logoUrl
      ? [
          {
            src: `/api/pwa-icon?size=192&v=${logoHash}`,
            sizes: '192x192',
            type: detectedMime,
            purpose: 'any',
          },
          {
            src: `/api/pwa-icon?size=512&v=${logoHash}`,
            sizes: '512x512',
            type: detectedMime,
            purpose: 'any',
          },
        ]
      : [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ];

    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.status(200).json({
      id: '/',
      name: 'Ravi Mobile & Electronic',
      short_name: 'Ravi Mobile',
      description:
        'Shop Mobiles, Accessories, Fashion, Electronics & Solar, and Kids & Toys with instant QR Loyalty Discounts at Ravi Mobile & Electronic, Pondi Kala.',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: '#ffffff',
      theme_color: '#e11d48',
      categories: ['shopping', 'lifestyle'],
      icons,
    });
  });

  // --- Public Catalog & Store Data ---
  app.get('/api/products', async (req, res) => {
    try {
      const light = req.query.light === '1' || req.query.light === 'true';
      const db = await getFastStore();
      const reviewSummaries: Record<string, ProductRatingSummary> = {};
      for (const p of db.products) {
        const prodReviews = db.reviews.filter((r) => r.productId === p.id);
        if (prodReviews.length > 0) {
          reviewSummaries[p.id] = computeProductRatingSummary(prodReviews);
        }
      }
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      res.json({
        products: light ? db.products.map(toLightweightProduct) : db.products,
        reviewSummaries,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/products/:id/image', async (req, res) => {
    try {
      const productId = decodeURIComponent(req.params.id || '').trim();
      const db = await getFastStore();
      const product = db.products.find((p) => p.id === productId);
      if (!product) {
        res.status(404).end();
        return;
      }
      const img = (product.images?.[0] || product.imageUrl || '').trim();
      const dataMatch =
        /^data:(image\/(?:png|jpeg|jpg|webp|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
          img,
        );
      if (dataMatch) {
        const rawMime = dataMatch[1].toLowerCase();
        const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
        const buf = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
        res.status(200).send(buf);
        return;
      }
      if (img.startsWith('/uploads/') || img.startsWith('https://') || img.startsWith('http://')) {
        res.redirect(302, img);
        return;
      }
      res.status(404).end();
    } catch {
      res.status(500).end();
    }
  });

  app.get('/api/products/:id', async (req, res) => {
    try {
      const productId = decodeURIComponent(req.params.id || '').trim();
      const db = await getFastStore();
      const product = db.products.find((p) => p.id === productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      const productReviews = db.reviews
        .filter((r) => r.productId === productId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      res.setHeader('Cache-Control', 'public, max-age=10, stale-while-revalidate=30');
      res.json({
        product,
        reviews: productReviews,
        summary: computeProductRatingSummary(productReviews),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/products/:id/reviews', async (req, res) => {
    try {
      const productId = decodeURIComponent(req.params.id || '').trim();
      const db = await getFastStore();
      const productReviews = db.reviews
        .filter((r) => r.productId === productId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      res.json({
        reviews: productReviews,
        summary: computeProductRatingSummary(productReviews),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/products/:id/reviews', async (req, res) => {
    try {
      const productId = decodeURIComponent(req.params.id || '').trim();
      const db = await refreshFromSupabase();
      const product = db.products.find((p) => p.id === productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }

      const rating = Math.round(Number(req.body?.rating) || 0);
      if (rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
        return;
      }

      const comment = String(req.body?.comment || '').trim().slice(0, 1000);
      if (comment.length < 2) {
        res.status(400).json({ error: 'Please write a short review comment.' });
        return;
      }

      const customerId = String(req.body?.customerId || '').trim() || undefined;
      const customerMobile =
        String(req.body?.customerMobile || '').replace(/\D/g, '') || undefined;
      let customerName = String(req.body?.customerName || '').trim().slice(0, 80);
      if (!customerName && customerId) {
        customerName =
          db.customers.find((c) => c.id === customerId)?.name || '';
      }
      if (!customerName) {
        res.status(400).json({ error: 'Please enter your name for the review.' });
        return;
      }

      const rawPhotos = Array.isArray(req.body?.photos)
        ? (req.body.photos as unknown[])
        : [];
      const photos: string[] = [];
      for (const p of rawPhotos.slice(0, 3)) {
        if (typeof p === 'string' && p.startsWith('data:image/') && p.length <= 650_000) {
          photos.push(p);
        }
      }

      const verifiedBuyer = db.orders.some(
        (o) =>
          o.status !== 'Cancelled' &&
          ((customerId && o.customerId === customerId) ||
            (customerMobile && o.mobile === customerMobile)) &&
          o.items.some((i) => i.productId === productId),
      );

      const savedReview = await insertProductReviewToSupabase(
        {
          productId,
          customerId,
          customerName,
          customerMobile,
          rating,
          comment,
          ...(photos.length > 0 ? { photos } : {}),
          verifiedBuyer,
        },
        db,
      );

      const productReviews = db.reviews
        .filter((r) => r.productId === productId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        );
      const summary = computeProductRatingSummary(productReviews);
      broadcastEvent('review:created', { productId, review: savedReview, summary });

      res.status(201).json({
        review: savedReview,
        reviews: productReviews,
        summary,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/pincodes', async (_req, res) => {
    try {
      const db = await getFastStore();
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      res.json({
        pincodes: db.pincodes,
        deliveryPincodes: db.settings.deliveryPincodes ?? [],
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/pincodes/check', async (req, res) => {
    const raw = normalizePincode(req.query.pincode);
    const db = await getFastStore();
    const matched = findServiceablePincode(
      raw,
      db.pincodes,
      db.settings.deliveryPincodes,
    );
    if (!matched) {
      res.json({
        available: false,
        serviceable: false,
        message:
          'Abhi delivery sirf local area (Jaisinghnagar / Beohari / Bansagar - 484774, 484665, 484771) me uplabdh hai.',
      });
      return;
    }
    res.json({
      available: true,
      serviceable: true,
      pincode: matched,
      message: formatDeliveryAvailableMessage(matched),
    });
  });

  // --- Customer Visual Search (Gemini Vision) ---
  app.post('/api/search/visual', async (req, res) => {
    try {
      const imageDataUrl = String(req.body?.imageDataUrl || '');
      const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
        imageDataUrl,
      );
      if (!match) {
        res.status(400).json({
          error: 'Please upload a valid PNG, JPEG, or WebP photo to search.',
        });
        return;
      }

      const db = loadStore();
      const taxonomySummary = db.categoryTaxonomy
        .map((t) => `${t.category}: ${t.subcategories.join(', ')}`)
        .join(' | ');

      const { text: rawText } = await generateGeminiWithFallback({
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: match[1],
                data: match[2],
              },
            },
            {
              text: `Identify the product in this customer photo for "Ravi Mobile & Electronic".
Available categories & subcategories: ${taxonomySummary}.
Return JSON with:
- detectedLabel: short 2-3 word item name (e.g., "Bluetooth Earbuds", "Android Phone", "Solar Panel", "RC Toy Car")
- category: exact match from ["Mobiles", "Accessories", "Fashion", "Electronics & Solar", "Kids & Toys"]
- subcategory: closest subcategory from the available list
- searchKeywords: 1-2 single search words likely to match our catalog titles (e.g. "Bluetooth" or "Solar" or "Watch" or "Toy")`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedLabel: { type: Type.STRING },
              category: { type: Type.STRING },
              subcategory: { type: Type.STRING },
              searchKeywords: { type: Type.STRING },
            },
            required: [
              'detectedLabel',
              'category',
              'subcategory',
              'searchKeywords',
            ],
          },
        },
      });

      const parsed = JSON.parse(rawText || '{}') as {
        detectedLabel?: string;
        category?: string;
        subcategory?: string;
        searchKeywords?: string;
      };

      res.json({
        match: {
          detectedLabel: parsed.detectedLabel || 'Electronic Item',
          category: sanitizeCategory(parsed.category || 'Accessories'),
          subcategory: parsed.subcategory || '',
          searchKeywords: parsed.searchKeywords || '',
        },
      });
    } catch (err) {
      console.error('Visual search error:', err);
      res.status(503).json({
        error: 'AI Visual Search is temporarily busy. Please search by text or voice.',
      });
    }
  });

  function buildSmartFallbackReply(
    question: string,
    db: ReturnType<typeof loadStore>,
    requestedLang?: string,
  ): string {
    const q = question.toLowerCase();
    const isDevanagari = /[\u0900-\u097F]/.test(question) || requestedLang === 'hi';
    const isEnglishOnly =
      requestedLang === 'en' && !/(kaise|kya|kitna|kitne|kaun|dukan|chhoot|milega|bhai|namaste)/i.test(q);

    // 1. 0% Finance / EMI
    if (/(finance|emi|loan|फाइनेंस|किस्त|down\s*payment|kist)/i.test(q)) {
      if (isDevanagari) {
        return 'जी हाँ! हमारे यहाँ स्मार्टफ़ोन पर "0% मोबाइल फाइनेंस सुविधा उपलब्ध है"। आधार कार्ड और पैन कार्ड के साथ पोड़ी कला स्टोर पर आएं या 7999697974 पर कॉल/WhatsApp करें।';
      }
      if (isEnglishOnly) {
        return 'Yes! 0% Mobile Finance is available on smartphones at Ravi Mobile & Electronic. Please visit our Pondi Kala store with your Aadhaar & PAN card or call 7999697974 for quick eligibility checks.';
      }
      return 'Ji haan! Smartphones par "0% मोबाइल फाइनेंस सुविधा उपलब्ध है"। Aadhaar aur PAN card ke saath Pondi Kala store aayein ya 7999697974 par call/WhatsApp karein.';
    }

    // 2. CSC & Online Services
    if (/(csc|aadhaar|pan|ayushman|samagra|shram|sambal|form|photocopy|आधार|पैन|आयुष्मान|सरकारी|ऑनलाइन)/i.test(q)) {
      if (isDevanagari) {
        return 'रवि मोबाइल एण्ड इलेक्ट्रॉनिक में ये ऑनलाइन व CSC सेवाएं उपलब्ध हैं: आधार PVC प्रिंट व अपडेट, पैन कार्ड, आयुष्मान कार्ड, राशन कार्ड व समग्र ID, ई-श्रम व संबल कार्ड, ऑनलाइन फॉर्म और पासपोर्ट फोटो/फोटोकॉपी। संपर्क: 7999697974।';
      }
      if (isEnglishOnly) {
        return 'Our CSC & Online Services include Aadhaar PVC Print/Update, PAN Card, Ayushman Bharat Card, Ration/Samagra ID, E-Shram & Sambal Card, Online Exam Forms, and Passport Photo/Photocopy. Call 7999697974 for details.';
      }
      return 'Hamare yahan CSC & Online Services uplabdh hain: Aadhaar PVC Print/Update, PAN Card, Ayushman Card, Ration & Samagra ID, E-Shram & Sambal Card, Online Forms aur Passport Photo/Photocopy. Sampark: 7999697974.';
    }

    // 3. 2-Day Return Policy
    if (/(return|replace|exchange|warranty|damage|रिटर्न|वापसी|बदलाव|गारंटी)/i.test(q)) {
      if (isDevanagari) {
        return 'हमारी 2-दिन (48 घंटे) रिप्लेसमेंट पॉलिसी के तहत केवल मैन्युफैक्चरिंग डिफेक्ट होने पर ओरिजिनल बॉक्स व बिल के साथ बदलाव होता है। फिजिकल या पानी से डैमेज पर रिटर्न लागू नहीं होता।';
      }
      if (isEnglishOnly) {
        return 'Under our 2-Day (48h) Replacement Policy, manufacturing defects are replaced with the original box & invoice intact. Physical or liquid/water damage is not eligible for return.';
      }
      return '2-Day (48 ghante) Return Policy me sirf manufacturing defect par original box aur bill ke saath replacement hota hai. Physical ya water damage par return nahi hota.';
    }

    // 4. QR Card / Loyalty / Discount / Wallet
    if (/(qr|card|loyalty|discount|tier|wallet|referral|कार्ड|छूट|वॉलेट|रेफर)/i.test(q)) {
      if (isDevanagari) {
        return 'हमारे डिजिटल QR लॉयल्टी कार्ड से आपको हर खरीदारी पर 5% से 25% तक छूट, वॉलेट बैलेंस और रिवॉर्ड पॉइंट्स मिलते हैं। "My Card" टैब से आप अपना कार्ड बना व PNG में डाउनलोड कर सकते हैं।';
      }
      if (isEnglishOnly) {
        return 'With your Digital QR Loyalty Card, you unlock 5% to 25% tiered profit discounts, wallet balance, and reward points on online & in-store purchases. Create and download your PNG card in the "My Card" tab!';
      }
      return 'Digital QR Loyalty Card se har kharidari par 5% se 25% tak chhoot, wallet balance aur points milte hain. "My Card" tab me apna card banayein aur PNG download karein!';
    }

    // 5. Store Address / Pincode / Delivery / Repair
    if (/(address|location|where|pincode|delivery|repair|combo|charging|ic|पता|कहाँ|डिलीवरी|पिनकोड|रिपेयर)/i.test(q)) {
      const pins = db.pincodes
        .filter((p) => p.isActive)
        .map((p) => `${p.pincode} (${p.villageName})`)
        .join(', ');
      if (isDevanagari) {
        return `दुकान का पता: रवि मोबाइल एण्ड इलेक्ट्रॉनिक, SBI कियोस्क के पास, मेन रोड, पोड़ी कला (ब्यौहारी के पास), जिला शहडोल (म.प्र.)। मोबाइल: 7999697974। सक्रिय डिलीवरी पिनकोड: ${pins || '484774'}। उसी दिन मोबाइल रिपेयरिंग भी उपलब्ध है।`;
      }
      if (isEnglishOnly) {
        return `Store Address: Ravi Mobile & Electronic, Near SBI Kiosk, Main Road, Pondi Kala (Near Beohari), Dist. Shahdol, MP. Helpline/WhatsApp: 7999697974. Active delivery pincodes: ${pins || '484774'}. Same-day mobile repair is also available!`;
      }
      return `Dukan ka pata: Ravi Mobile & Electronic, SBI Kiosk ke paas, Main Road, Pondi Kala (Near Beohari), Dist. Shahdol, MP | Mobile: 7999697974. Active delivery pincodes: ${pins || '484774'}. Same-day mobile repair bhi uplabdh hai!`;
    }

    // 6. Product Search Match from Live Catalog
    const tokens = q
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const synonymMap: Record<string, string[]> = {
      pankha: ['fan'],
      पंखा: ['fan'],
      कूलर: ['cooler'],
      तार: ['wire'],
      बिजली: ['wire', 'bulb', 'tubelight'],
      घड़ी: ['watch'],
      चश्मा: ['chashma'],
      बेल्ट: ['belt'],
      टोपी: ['topi'],
      पर्स: ['purse'],
      फोन: ['mobile', 'android', 'keypad', '5g'],
      मोबाइल: ['mobile', 'android', 'keypad', '5g'],
      बैटरी: ['battery'],
      सोलर: ['solar'],
      बल्ब: ['bulb'],
    };
    const expandedTokens = new Set<string>(tokens);
    for (const t of tokens) {
      for (const syn of synonymMap[t] || []) {
        expandedTokens.add(syn);
      }
    }

    const matchedProducts = db.products
      .map((p) => {
        const hay =
          `${p.title} ${p.category} ${p.subcategory} ${p.description}`.toLowerCase();
        let hits = 0;
        for (const tok of expandedTokens) {
          if (hay.includes(tok)) hits += 1;
        }
        return { product: p, hits };
      })
      .filter((item) => item.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 3)
      .map((item) => item.product);

    if (matchedProducts.length > 0) {
      const list = matchedProducts
        .map(
          (p) =>
            `• ${p.title}: ₹${p.price.toLocaleString('en-IN')} (QR Card ${p.qrDiscountPercent}% extra off)`,
        )
        .join('\n');
      if (isDevanagari) {
        return `रवि मोबाइल एण्ड इलेक्ट्रॉनिक में उपलब्ध प्रमुख विकल्प:\n${list}\nअधिक जानकारी या ऑर्डर के लिए 7999697974 पर संपर्क करें।`;
      }
      if (isEnglishOnly) {
        return `Top available matches at Ravi Mobile & Electronic:\n${list}\nTap any item in Catalog to add to cart or call 7999697974.`;
      }
      return `Ravi Mobile & Electronic me yeh items uplabdh hain:\n${list}\nOrder karne ya rate poochhne ke liye 7999697974 par WhatsApp ya call karein.`;
    }

    // 7. General friendly store greeting + overview
    const sampleItems = db.products
      .slice(0, 3)
      .map((p) => `${p.title} (₹${p.price.toLocaleString('en-IN')})`)
      .join(', ');
    if (isDevanagari) {
      return `नमस्ते! रवि मोबाइल एण्ड इलेक्ट्रॉनिक (पोड़ी कला, शहडोल) में आपका स्वागत है। हमारे पास मोबाइल (${sampleItems}), एक्सेसरीज, फैशन, पंखा, कूलर, सोलर व CSC सेवाएं उपलब्ध हैं। QR कार्ड से 5%–25% छूट और 0% मोबाइल फाइनेंस का लाभ उठाएं! हेल्पलाइन: 7999697974।`;
    }
    if (isEnglishOnly) {
      return `Namaste! Welcome to Ravi Mobile & Electronic (Pondi Kala, Beohari, Shahdol). We offer Android & Keypad phones (${sampleItems}), accessories, fashion, fans, coolers, solar kits, 0% mobile finance, and CSC services with 5%–25% QR loyalty savings. Helpline: 7999697974.`;
    }
    return `Namaste! Ravi Mobile & Electronic (Pondi Kala, Shahdol) me aapka swagat hai. Hamare paas Android/Keypad phones (${sampleItems}), accessories, fashion, pankha, cooler, solar, 0% mobile finance aur CSC services sab uplabdh hain—QR Card se 5%–25% chhoot ke saath! Call/WhatsApp: 7999697974.`;
  }

  // --- Customer AI Shopping & Store Assistant Chatbot ---
  app.post('/api/chat', async (req, res) => {
    const rawMessages = Array.isArray(req.body?.messages)
      ? req.body.messages
      : [];
    const requestedLang =
      typeof req.body?.language === 'string' ? req.body.language : undefined;
    const sanitized = rawMessages
      .slice(-10)
      .map((m: Record<string, unknown>) => ({
        role: m?.role === 'model' ? 'model' : 'user',
        text: String(m?.text || '').trim().slice(0, 800),
      }))
      .filter((m: { text: string }) => m.text.length > 0);

    const db = loadStore();
    const lastUserMessage =
      [...sanitized].reverse().find((m: { role: string }) => m.role === 'user')
        ?.text || 'Hello';

    if (sanitized.length === 0) {
      res.json({
        reply: buildSmartFallbackReply('hello', db, requestedLang),
        source: 'fallback',
      });
      return;
    }

    const catalogSummary = db.products
      .slice(0, 30)
      .map(
        (p) =>
          `- ${p.title} (${p.category} > ${p.subcategory}): ₹${p.price} (MRP ₹${p.mrp}, QR Discount ${p.qrDiscountPercent}%)`,
      )
      .join('\n');
    const activePins = db.pincodes
      .filter((p) => p.isActive)
      .map((p) => `${p.pincode} (${p.villageName}, ₹${p.deliveryCharge} delivery)`)
      .join(', ');

    const langHint =
      requestedLang === 'hi'
        ? 'Prefer replying in clear Hindi (Devanagari) unless user wrote strictly in English.'
        : requestedLang === 'hinglish'
        ? 'Prefer replying in friendly Hinglish unless user wrote in pure Hindi.'
        : 'Reply in the same language as the customer (Hindi, English, or Hinglish).';

    const systemPrompt = `You are "Ravi AI Assistant", the friendly Hindi/Hinglish/English customer helper for "Ravi Mobile & Electronic (रवि मोबाइल एण्ड इलेक्ट्रॉनिक)".
Store Details:
- Address: SBI Kiosk ke paas, Main Road, Pondi Kala (Near Beohari), Dist. Shahdol, Madhya Pradesh.
- Proprietor & Helpline / WhatsApp: Ravendra Gupta (Ravi) — 7999697974.
- Finance: "0% मोबाइल फाइनेंस सुविधा उपलब्ध है" on smartphones (no external bank/financier brand names — tell customers they can check eligibility in-app or visit the store with Aadhaar & PAN).
- Mobile Repairing: Same-day repair for Charging Pin, Display Combo, Battery Replacement, IC Repair, Mic/Speaker, and Software.
- CSC & Online Services (ऑनलाइन व सरकारी सेवाएं): Aadhaar PVC Print & Update, PAN Card (New/Correction), Ayushman Bharat Health Card, Ration Card & Samagra ID, E-Shram & Sambal Card, Online Form & Exam Apply, Passport Photo & Photocopy (NO banking/ATM services).
- Loyalty QR Card: Customers get 5% to 25% tiered profit discount on purchases + wallet/points rewards.
- Return Policy: 2-day (48h) replacement strictly for verified manufacturing defects with original box & bill (no physical/water damage returns).
- Active Delivery Pincodes: ${activePins || '484774 (Pondi Kala & Beohari)'}.
- Current Offer Banner: ${db.settings.offerTickerText}
- Live Catalog Sample:
${catalogSummary}

Guidelines:
- ${langHint}
- Never invent prices or products not listed; if unsure, invite them to call/WhatsApp 7999697974.
- Keep answers concise (2-5 sentences) and easy to read on mobile.`;

    if (process.env.GEMINI_API_KEY) {
      const contents = sanitized.map((m: { role: string; text: string }) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));
      try {
        const { text: reply, model: usedModel } =
          await generateGeminiWithFallback({
            contents,
            config: {
              systemInstruction: systemPrompt,
            },
          });
        if (reply) {
          res.json({ reply, source: usedModel });
          return;
        }
      } catch (err) {
        console.warn('Chatbot Gemini fallback triggered:', err);
      }
    }

    res.json({
      reply: buildSmartFallbackReply(lastUserMessage, db, requestedLang),
      source: 'fallback',
    });
  });

  // --- Customer Registration (5 Mandatory Fields + Salted PBKDF2 Password) ---
  app.post('/api/auth/register', async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const mobile = String(req.body?.mobile || '').replace(/\D/g, '');
      const address = String(req.body?.address || '').trim();
      const username = String(req.body?.username || '')
        .trim()
        .toLowerCase();
      const password = String(req.body?.password || '').trim();
      const referralInput = String(req.body?.referralCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '');

      if (!name || name.length < 2) {
        res.status(400).json({
          error: 'Please enter your full name (at least 2 characters).',
        });
        return;
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        res.status(400).json({
          error:
            'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
        });
        return;
      }
      if (!address || address.length < 5) {
        res.status(400).json({
          error:
            'Please enter your complete delivery address (at least 5 characters).',
        });
        return;
      }
      if (!/^[a-z0-9._-]{3,24}$/.test(username)) {
        res.status(400).json({
          error:
            'Username must be 3–24 characters using lowercase letters, numbers, dots, hyphens, or underscores.',
        });
        return;
      }
      if (!password || password.length < 4 || password.length > 64) {
        res.status(400).json({
          error: 'Password must be at least 4 characters long.',
        });
        return;
      }

      const db = await refreshFromSupabase();
      const existingByMobile = db.customers.find((c) => c.mobile === mobile);
      if (existingByMobile) {
        res.status(409).json({
          error:
            'This 10-digit mobile number is already registered. Please login instead.',
        });
        return;
      }

      const existingByUsername = db.customers.find(
        (c) => (c.username || '').toLowerCase() === username,
      );
      if (existingByUsername) {
        res.status(409).json({
          error:
            'This username is already taken. Please choose another username.',
        });
        return;
      }

      const rewardType =
        db.settings.referralRewardType === 'wallet' ? 'wallet' : 'points';
      const referrerAmt = Math.max(
        0,
        Math.round(db.settings.referralRewardReferrer ?? 100),
      );
      const friendAmt = Math.max(
        0,
        Math.round(db.settings.referralRewardFriend ?? 50),
      );

      let bonusPoints = 50;
      let bonusWallet = 0;
      let referredBy: string | undefined;

      if (referralInput) {
        const referrer = db.customers.find(
          (c) =>
            c.referralCode.toUpperCase() === referralInput ||
            c.qrId.toUpperCase() === referralInput,
        );
        if (referrer) {
          if (rewardType === 'wallet') {
            referrer.walletBalance = (referrer.walletBalance || 0) + referrerAmt;
            bonusWallet += friendAmt;
          } else {
            referrer.points += referrerAmt;
            bonusPoints += friendAmt;
          }
          referredBy = referrer.referralCode;
          const savedRef = await upsertCustomerInSupabase(referrer, db);
          broadcastEvent('customer:updated', savedRef);
        }
      }

      const passwordHash = hashPin(password);
      db.nextCustomerNumber += 1;

      const newCustomer: Customer = {
        id: crypto.randomUUID(),
        name,
        mobile,
        username,
        address,
        qrId: generateUniqueQrId(db.customers),
        referralCode: generateUniqueReferralCode(db.customers),
        referredBy,
        points: bonusPoints,
        walletBalance: bonusWallet,
        tierPercent: 5,
        visitsCount: 0,
        totalSavings: 0,
        isActive: true,
        createdAt: new Date().toISOString(),
      };

      const savedNew = await upsertCustomerInSupabase(
        newCustomer,
        db,
        passwordHash,
      );
      broadcastEvent('customer:updated', savedNew);
      res.status(201).json({ customer: savedNew, isNew: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Customer Login (Username OR 10-digit Mobile + Password) ---
  app.post('/api/auth/login', async (req, res) => {
    try {
      const rawIdentifier = String(
        req.body?.identifier || req.body?.username || req.body?.mobile || '',
      ).trim();
      const password = String(req.body?.password || '').trim();

      if (!rawIdentifier || !password) {
        res.status(400).json({
          error: 'Please enter your Username (or 10-digit Mobile) and Password.',
        });
        return;
      }

      const db = await refreshFromSupabase();
      const digitsOnly = rawIdentifier.replace(/\D/g, '');
      const isMobileLookup =
        /^[6-9]\d{9}$/.test(digitsOnly) &&
        digitsOnly.length === rawIdentifier.replace(/[\s+-]/g, '').length;
      const lowerId = rawIdentifier.toLowerCase();

      const customer = db.customers.find((c) => {
        if (isMobileLookup && c.mobile === digitsOnly) return true;
        return (
          (c.username || '').toLowerCase() === lowerId ||
          c.mobile === rawIdentifier
        );
      });

      if (!customer) {
        res.status(401).json({
          error: 'Invalid username/mobile number or password.',
        });
        return;
      }

      if (customer.isActive === false) {
        res.status(403).json({
          error:
            'This Loyalty QR Card is blocked. Please contact store 7999697974.',
        });
        return;
      }

      const storedHash = getCustomerPasswordHash(customer.id);
      if (!storedHash) {
        res.status(401).json({
          error:
            'No password is set for this card yet. Please ask the store owner to reset your password or register a new account.',
        });
        return;
      }

      if (!verifyPinHash(password, storedHash)) {
        res.status(401).json({
          error: 'Invalid username/mobile number or password.',
        });
        return;
      }

      res.json({ customer, isNew: false });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/customers/by-qr/:qrId', async (req, res) => {
    try {
      const qrId = decodeURIComponent(req.params.qrId || '').trim().toUpperCase();
      const db = await refreshFromSupabase();
      const customer = db.customers.find(
        (c) =>
          c.qrId.toUpperCase() === qrId ||
          c.mobile === qrId ||
          c.referralCode.toUpperCase() === qrId ||
          c.id.toUpperCase() === qrId,
      );
      if (!customer) {
        res.status(404).json({ error: 'Customer QR ID not found.' });
        return;
      }
      if (customer.isActive === false) {
        res.status(403).json({
          error:
            'This Loyalty QR Card is blocked. Please contact store 7999697974.',
        });
        return;
      }
      res.json({ customer });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Orders & Live Checkout ---
  app.get('/api/orders', async (req, res) => {
    try {
      const mobile = String(req.query.mobile || '').replace(/\D/g, '');
      const qrId = String(req.query.qrId || '').trim().toUpperCase();
      const db = await refreshFromSupabase();
      let filtered = db.orders;
      if (mobile || qrId) {
        filtered = db.orders.filter(
          (o) =>
            (mobile && o.mobile === mobile) ||
            (qrId && o.qrCodeUsed?.toUpperCase() === qrId),
        );
      }
      const sorted = [...filtered].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      res.json({ orders: sorted });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/orders', async (req, res) => {
    try {
      const customerName = String(req.body?.customerName || '').trim();
      const mobile = String(req.body?.mobile || '').replace(/\D/g, '');
      const address = String(req.body?.address || '').trim();
      const pincode = normalizePincode(req.body?.pincode);
      const qrCodeUsed = String(req.body?.qrCodeUsed || '').trim().toUpperCase();
      const redeemPoints = Boolean(req.body?.redeemPoints);
      const redeemWallet = Boolean(req.body?.redeemWallet);
      const paymentMethod: PaymentMethod =
        req.body?.paymentMethod === 'UPI' ? 'UPI' : 'COD';
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

      if (!customerName || !/^[6-9]\d{9}$/.test(mobile) || !address) {
        res.status(400).json({
          error:
            'Name, valid 10-digit mobile number, and delivery address are required.',
        });
        return;
      }
      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Your cart is empty.' });
        return;
      }

      const db = await refreshFromSupabase();
      const servicePin = findServiceablePincode(
        pincode,
        db.pincodes,
        db.settings.deliveryPincodes,
      );
      if (!servicePin) {
        res.status(400).json({
          error:
            'Abhi delivery sirf local area (Jaisinghnagar / Beohari / Bansagar - 484774, 484665, 484771) me uplabdh hai.',
        });
        return;
      }

      let subtotal = 0;
      let qrDiscountAmount = 0;
      const validQrCustomer = qrCodeUsed
        ? db.customers.find(
            (c) =>
              c.qrId.toUpperCase() === qrCodeUsed ||
              c.referralCode.toUpperCase() === qrCodeUsed,
          )
        : undefined;

      if (qrCodeUsed && !validQrCustomer) {
        res.status(400).json({ error: 'Invalid Loyalty QR ID entered.' });
        return;
      }
      if (validQrCustomer && validQrCustomer.isActive === false) {
        res.status(403).json({
          error: 'This Loyalty QR Card is blocked. Contact store 7999697974.',
        });
        return;
      }

      const orderItems: Order['items'] = [];
      for (const rawItem of rawItems) {
        const product = db.products.find((p) => p.id === rawItem.productId);
        const qty = Math.max(1, Math.min(20, Number(rawItem.quantity) || 1));
        if (!product) continue;
        const lineTotal = product.price * qty;
        subtotal += lineTotal;
        if (validQrCustomer) {
          const effectivePct = Math.min(
            25,
            Math.max(5, validQrCustomer.tierPercent, product.qrDiscountPercent),
          );
          qrDiscountAmount += Math.round((lineTotal * effectivePct) / 100);
        }
        const selectedColor =
          typeof rawItem.selectedColor === 'string' &&
          rawItem.selectedColor.trim()
            ? rawItem.selectedColor.trim().slice(0, 40)
            : undefined;
        orderItems.push({
          productId: product.id,
          title: product.title,
          price: product.price,
          quantity: qty,
          qrDiscountPercent: product.qrDiscountPercent,
          imageUrl: product.imageUrl,
          ...(selectedColor ? { selectedColor } : {}),
        });
      }

      if (orderItems.length === 0) {
        res.status(400).json({ error: 'No valid products found in cart.' });
        return;
      }

      let pointsRedeemed = 0;
      if (validQrCustomer && redeemPoints && validQrCustomer.points > 0) {
        const maxRedeemable = Math.max(0, subtotal - qrDiscountAmount - 1);
        pointsRedeemed = Math.min(validQrCustomer.points, maxRedeemable);
        validQrCustomer.points -= pointsRedeemed;
      }

      let walletRedeemed = 0;
      if (
        validQrCustomer &&
        redeemWallet &&
        (validQrCustomer.walletBalance || 0) > 0
      ) {
        const maxWallet = Math.max(
          0,
          subtotal - qrDiscountAmount - pointsRedeemed - 1,
        );
        walletRedeemed = Math.min(validQrCustomer.walletBalance || 0, maxWallet);
        validQrCustomer.walletBalance = Math.max(
          0,
          (validQrCustomer.walletBalance || 0) - walletRedeemed,
        );
      }

      let updatedCustomer: Customer | undefined;
      if (validQrCustomer) {
        validQrCustomer.visitsCount = (validQrCustomer.visitsCount || 0) + 1;
        validQrCustomer.totalSavings =
          (validQrCustomer.totalSavings || 0) + qrDiscountAmount;
        validQrCustomer.tierPercent = getLoyaltyTierInfo(
          validQrCustomer.visitsCount,
          db.settings.loyaltyTiers,
        ).percent;
        validQrCustomer.points += Math.max(10, Math.round(subtotal * 0.02));
        updatedCustomer = await upsertCustomerInSupabase(validQrCustomer, db);
        broadcastEvent('customer:updated', updatedCustomer);
      }

      const totalAmount = Math.max(
        0,
        subtotal -
          qrDiscountAmount -
          pointsRedeemed -
          walletRedeemed +
          servicePin.deliveryCharge,
      );

      const orderNumber = `RME-${db.nextOrderNumber}`;
      db.nextOrderNumber += 1;
      const now = new Date().toISOString();

      const baseOrder: Omit<Order, 'fraudAnalysis'> = {
        id: 'pending',
        orderNumber,
        customerId: updatedCustomer?.id ?? validQrCustomer?.id,
        customerName,
        mobile,
        address,
        pincode: servicePin.pincode,
        villageName: servicePin.villageName,
        items: orderItems,
        subtotal,
        qrCodeUsed: updatedCustomer?.qrId ?? validQrCustomer?.qrId,
        qrDiscountAmount,
        pointsRedeemed,
        walletRedeemed,
        deliveryCharge: servicePin.deliveryCharge,
        totalAmount,
        paymentMethod,
        status: 'Order Placed',
        createdAt: now,
        updatedAt: now,
      };

      const fraudAnalysis = evaluateOrderFraud(
        baseOrder,
        db.orders,
        db.customers,
      );
      const { id: _unused, ...orderWithoutId } = baseOrder;
      const newOrder = await insertOrderToSupabase(
        { ...orderWithoutId, fraudAnalysis },
        db,
      );

      broadcastEvent('order:created', newOrder);
      res.status(201).json({
        order: newOrder,
        customer: updatedCustomer ?? validQrCustomer,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Auth Step 1: Secret Passcode Verification ---
  app.post('/api/admin/verify-passcode', async (req, res) => {
    try {
      const passcode = String(req.body?.passcode || '').trim();
      if (!passcode) {
        res.status(400).json({ error: 'Please enter the Security Passcode.' });
        return;
      }

      const db = await refreshFromSupabase();
      const now = Date.now();
      if (db.adminLockout.lockedUntil > now) {
        const minsLeft = Math.max(
          1,
          Math.ceil((db.adminLockout.lockedUntil - now) / 60000),
        );
        res.status(429).json({
          error: `Too many failed attempts. Locked for ${minsLeft} min.`,
          lockedUntil: db.adminLockout.lockedUntil,
          remainingAttempts: 0,
        });
        return;
      }

      const expectedPasscode =
        process.env.ADMIN_PASSCODE?.trim() || 'RAVI@2026';
      const a = Buffer.from(passcode);
      const b = Buffer.from(expectedPasscode);
      const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);

      if (!isMatch) {
        const nextAttempts = (db.adminLockout.attempts || 0) + 1;
        if (nextAttempts >= 3) {
          const lockedUntil = now + 5 * 60 * 1000;
          db.adminLockout = { attempts: 0, lockedUntil };
          await saveSettingsToSupabase(db);
          res.status(429).json({
            error:
              'Incorrect Security Passcode 3 times. Locked for 5 minutes.',
            lockedUntil,
            remainingAttempts: 0,
          });
          return;
        }
        db.adminLockout = { attempts: nextAttempts, lockedUntil: 0 };
        await saveSettingsToSupabase(db);
        const remaining = 3 - nextAttempts;
        res.status(401).json({
          error: `Incorrect Security Passcode. (${remaining} attempt${remaining === 1 ? '' : 's'} left)`,
          remainingAttempts: remaining,
        });
        return;
      }

      const passcodeToken = createPasscodeToken();
      res.json({ ok: true, passcodeToken });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Auth Step 2: Store PIN Verification ---
  app.post('/api/admin/login', async (req, res) => {
    try {
      const passcodeToken = String(req.body?.passcodeToken || '').trim();
      if (!verifyPasscodeToken(passcodeToken)) {
        res.status(403).json({
          error: 'Step 1 security passcode verification required.',
        });
        return;
      }

      const pin = String(req.body?.pin || '').trim();
      if (!pin) {
        res.status(400).json({ error: 'Please enter Admin PIN.' });
        return;
      }

      const db = await refreshFromSupabase();
      const now = Date.now();
      if (db.adminLockout.lockedUntil > now) {
        const minsLeft = Math.max(
          1,
          Math.ceil((db.adminLockout.lockedUntil - now) / 60000),
        );
        res.status(429).json({
          error: `Too many failed attempts. Locked for ${minsLeft} min.`,
          lockedUntil: db.adminLockout.lockedUntil,
          remainingAttempts: 0,
        });
        return;
      }

      const envPin = process.env.ADMIN_PIN?.trim();

      let isValid = false;
      if (envPin) {
        const a = Buffer.from(pin);
        const b = Buffer.from(envPin);
        isValid = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else if (db.adminPinHash) {
        isValid = verifyPinHash(pin, db.adminPinHash);
      } else {
        db.adminPinHash = hashPin('7974');
        await saveSettingsToSupabase(db);
        isValid = verifyPinHash(pin, db.adminPinHash);
      }

      if (!isValid) {
        const nextAttempts = (db.adminLockout.attempts || 0) + 1;
        if (nextAttempts >= 3) {
          const lockedUntil = now + 5 * 60 * 1000;
          db.adminLockout = { attempts: 0, lockedUntil };
          await saveSettingsToSupabase(db);
          res.status(429).json({
            error: 'Incorrect PIN 3 times. Admin access locked for 5 minutes.',
            lockedUntil,
            remainingAttempts: 0,
          });
          return;
        }
        db.adminLockout = { attempts: nextAttempts, lockedUntil: 0 };
        await saveSettingsToSupabase(db);
        const remaining = 3 - nextAttempts;
        res.status(401).json({
          error: `Incorrect Admin PIN. (${remaining} attempt${remaining === 1 ? '' : 's'} left)`,
          remainingAttempts: remaining,
        });
        return;
      }

      if (db.adminLockout.attempts > 0 || db.adminLockout.lockedUntil > 0) {
        db.adminLockout = { attempts: 0, lockedUntil: 0 };
        await saveSettingsToSupabase(db);
      }

      const token = createAdminToken();
      res.json({ token });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/change-pin', requireAdminAuth, async (req, res) => {
    try {
      const newPin = String(req.body?.newPin || '').trim();
      if (!/^\d{4,8}$/.test(newPin)) {
        res.status(400).json({ error: 'PIN must be 4 to 8 digits.' });
        return;
      }
      const db = await refreshFromSupabase();
      db.adminPinHash = hashPin(newPin);
      await saveSettingsToSupabase(db);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Settings (Offer Ticker, Schedule, Logo, Hero Banner, Repair Banner & Referral Rewards) ---
  app.patch('/api/admin/settings', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      if (typeof req.body?.offerTickerText === 'string') {
        db.settings.offerTickerText = req.body.offerTickerText.trim();
      }
      if (typeof req.body?.offerTickerEnabled === 'boolean') {
        db.settings.offerTickerEnabled = req.body.offerTickerEnabled;
      }
      if (typeof req.body?.offerScheduleStart === 'string') {
        db.settings.offerScheduleStart = req.body.offerScheduleStart.trim();
      }
      if (typeof req.body?.offerScheduleEnd === 'string') {
        db.settings.offerScheduleEnd = req.body.offerScheduleEnd.trim();
      }
      if (typeof req.body?.logoDataUrl === 'string') {
        if (req.body.logoDataUrl === '') {
          db.settings.logoUrl = '';
        } else if (req.body.logoDataUrl.startsWith('data:image/')) {
          db.settings.logoUrl = saveUploadedDataUrl(
            req.body.logoDataUrl,
            'logo',
          );
        }
      }
      if (typeof req.body?.heroBannerDataUrl === 'string') {
        if (req.body.heroBannerDataUrl === '') {
          db.settings.heroBannerUrl = '';
        } else if (req.body.heroBannerDataUrl.startsWith('data:image/')) {
          db.settings.heroBannerUrl = saveUploadedDataUrl(
            req.body.heroBannerDataUrl,
            'hero',
          );
        }
      }
      if (
        req.body?.referralRewardType === 'points' ||
        req.body?.referralRewardType === 'wallet'
      ) {
        db.settings.referralRewardType = req.body.referralRewardType;
      }
      if (req.body?.referralRewardReferrer !== undefined) {
        db.settings.referralRewardReferrer = Math.max(
          0,
          Math.round(Number(req.body.referralRewardReferrer) || 0),
        );
      }
      if (req.body?.referralRewardFriend !== undefined) {
        db.settings.referralRewardFriend = Math.max(
          0,
          Math.round(Number(req.body.referralRewardFriend) || 0),
        );
      }
      if (req.body?.featuredProductsLimit !== undefined) {
        db.settings.featuredProductsLimit = normalizeFeaturedProductsLimit(
          req.body.featuredProductsLimit,
        );
      }
      if (req.body?.storeCardDiscountPercent !== undefined) {
        db.settings.storeCardDiscountPercent = normalizeStoreCardDiscountPercent(
          req.body.storeCardDiscountPercent,
        );
      }
      if (Array.isArray(req.body?.loyaltyTiers)) {
        const cleanedTiers: LoyaltyTierConfig[] = req.body.loyaltyTiers
          .slice(0, 5)
          .map((t: Record<string, unknown>, idx: number) => ({
            name: String(t?.name || `Tier ${idx + 1}`).trim() || `Tier ${idx + 1}`,
            percent: Math.min(25, Math.max(5, Math.round(Number(t?.percent) || 5))),
            minVisits: Math.max(0, Math.round(Number(t?.minVisits) || 0)),
          }))
          .sort((a: LoyaltyTierConfig, b: LoyaltyTierConfig) => a.minVisits - b.minVisits);
        if (cleanedTiers.length > 0) {
          db.settings.loyaltyTiers = cleanedTiers;
          for (const cust of db.customers) {
            cust.tierPercent = getLoyaltyTierInfo(
              cust.visitsCount || 0,
              cleanedTiers,
            ).percent;
            await upsertCustomerInSupabase(cust, db);
          }
        }
      }
      if (req.body?.repairBanner && typeof req.body.repairBanner === 'object') {
        const rb = req.body.repairBanner as Record<string, unknown>;
        const current =
          db.settings.repairBanner ?? structuredClone(DEFAULT_REPAIR_BANNER_SETTINGS);
        const rawVideoUrl =
          typeof rb.videoUrl === 'string' ? rb.videoUrl.trim() : current.videoUrl;
        const safeVideoUrl =
          rawVideoUrl === '' ||
          rawVideoUrl.startsWith('/uploads/') ||
          rawVideoUrl.startsWith('https://') ||
          rawVideoUrl.startsWith('http://')
            ? rawVideoUrl
            : current.videoUrl;

        const validKeys: RepairPartKey[] = [
          'display',
          'charging',
          'battery',
          'ic',
          'audio',
        ];
        let nextParts: RepairPartConfig[] = current.parts;
        if (Array.isArray(rb.parts) && rb.parts.length > 0) {
          nextParts = validKeys.map((k) => {
            const incoming = (rb.parts as Record<string, unknown>[]).find(
              (p) => p?.key === k,
            );
            const fallback =
              current.parts.find((p) => p.key === k) ??
              DEFAULT_REPAIR_BANNER_SETTINGS.parts.find((p) => p.key === k)!;
            if (!incoming) return fallback;
            return {
              key: k,
              hindiTitle:
                String(incoming.hindiTitle || fallback.hindiTitle).trim() ||
                fallback.hindiTitle,
              englishTitle:
                String(incoming.englishTitle || fallback.englishTitle).trim() ||
                fallback.englishTitle,
              detail:
                String(incoming.detail || fallback.detail).trim() ||
                fallback.detail,
              serviceTag:
                String(incoming.serviceTag || fallback.serviceTag).trim() ||
                fallback.serviceTag,
              enabled:
                typeof incoming.enabled === 'boolean'
                  ? incoming.enabled
                  : fallback.enabled,
            };
          });
        }

        const sanitizedPhone =
          typeof rb.whatsappPhone === 'string'
            ? rb.whatsappPhone.replace(/\D/g, '').slice(-10) ||
              current.whatsappPhone
            : current.whatsappPhone;

        db.settings.repairBanner = {
          enabled:
            typeof rb.enabled === 'boolean' ? rb.enabled : current.enabled,
          badgeText:
            typeof rb.badgeText === 'string'
              ? rb.badgeText.trim() || current.badgeText
              : current.badgeText,
          title: typeof rb.title === 'string' ? rb.title.trim() : current.title,
          subtitle:
            typeof rb.subtitle === 'string' ? rb.subtitle.trim() : current.subtitle,
          whatsappPhone: sanitizedPhone,
          videoUrl: safeVideoUrl,
          videoTitle:
            typeof rb.videoTitle === 'string'
              ? rb.videoTitle.trim() || current.videoTitle
              : current.videoTitle,
          videoEnabled:
            typeof rb.videoEnabled === 'boolean'
              ? rb.videoEnabled
              : current.videoEnabled,
          parts: nextParts,
        };
      }
      await saveSettingsToSupabase(db);
      broadcastEvent('settings:updated', db.settings);
      res.json({ settings: db.settings });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to update settings.';
      res.status(400).json({ error: msg });
    }
  });

  // --- Admin Dynamic Category & Sub-Category Manager ---
  app.post('/api/admin/categories/subcategory', requireAdminAuth, async (req, res) => {
    try {
      const category = sanitizeCategory(String(req.body?.category || ''));
      const subcategory = String(req.body?.subcategory || '').trim();
      if (!subcategory || subcategory.length < 2) {
        res.status(400).json({ error: 'Sub-category name must be at least 2 characters.' });
        return;
      }
      const db = await refreshFromSupabase();
      const target = db.categoryTaxonomy.find((c) => c.category === category);
      if (!target) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      if (
        target.subcategories.some(
          (s) => s.toLowerCase() === subcategory.toLowerCase(),
        )
      ) {
        res.status(409).json({ error: `${subcategory} already exists under ${category}.` });
        return;
      }
      target.subcategories.push(subcategory);
      await saveSettingsToSupabase(db);
      broadcastEvent('taxonomy:updated', db.categoryTaxonomy);
      res.status(201).json({ categoryTaxonomy: db.categoryTaxonomy });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/admin/categories/subcategory', requireAdminAuth, async (req, res) => {
    try {
      const category = sanitizeCategory(String(req.body?.category || ''));
      const subcategory = String(req.body?.subcategory || '').trim();
      const db = await refreshFromSupabase();
      const target = db.categoryTaxonomy.find((c) => c.category === category);
      if (!target) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      if (target.subcategories.length <= 1) {
        res.status(400).json({ error: 'Keep at least one sub-category per department.' });
        return;
      }
      target.subcategories = target.subcategories.filter(
        (s) => s.toLowerCase() !== subcategory.toLowerCase(),
      );
      await saveSettingsToSupabase(db);
      broadcastEvent('taxonomy:updated', db.categoryTaxonomy);
      res.json({ categoryTaxonomy: db.categoryTaxonomy });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- AI Smart Product Uploader (with Smart Category Attributes) ---
  app.post('/api/admin/analyze-product', requireAdminAuth, async (req, res) => {
    try {
      const imageDataUrl = String(req.body?.imageDataUrl || '');
      const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
        imageDataUrl,
      );
      if (!match) {
        res.status(400).json({
          error: 'Please upload a valid PNG, JPEG, or WebP product photo.',
        });
        return;
      }

      const db = loadStore();
      const taxonomyList = db.categoryTaxonomy
        .map((t) => `- ${t.category}: ${t.subcategories.join(', ')}`)
        .join('\n');

      if (!process.env.GEMINI_API_KEY) {
        res.json({
          unavailable: true,
          message:
            'AI auto-fill is busy right now, you can still fill details manually and save',
        });
        return;
      }

      const { text: rawText } = await generateGeminiWithFallback({
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: match[1],
                data: match[2],
              },
            },
            {
              text: `You are the catalog assistant for "Ravi Mobile & Electronic", Pondi Kala (Beohari), Shahdol, MP.
Analyze this single product photo carefully and generate complete Indian retail catalog details:
- title: Catchy Hindi/English product title
- category: MUST be strictly one of: "Mobiles", "Accessories", "Fashion", "Electronics & Solar", "Kids & Toys"
- subcategory: Pick the closest match from:
${taxonomyList}
- description: Clear 2-sentence Hindi/English (Hinglish) customer-friendly description.
- specs: Array of 4 short key specification bullets.
- mrp: Realistic Indian retail MRP in INR (integer).
- discountPercent: Realistic retail discount percentage (integer 5 to 50).
- qrDiscountPercent: Suggested Loyalty QR Card extra discount percentage (integer 5 to 25).
- attributes: Fill category-specific fields (leave inapplicable fields as empty string ""):
  - ramStorage (for Mobiles, e.g. "8GB / 128GB")
  - battery (for Mobiles & Kids Toys, e.g. "5000mAh" or "Rechargeable USB")
  - size (for Fashion, e.g. "Free Size" or "42mm")
  - ageGroup (for Kids & Toys, e.g. "3+ Years")
  - material (for Fashion & Kids Toys, e.g. "ABS Plastic" or "Soft Plush")
  - wattageCapacity (for Accessories & Electronics/Solar, e.g. "20000mAh" or "20W")
  - compatibility (for Accessories & Electronics/Solar, e.g. "Universal Type-C" or "12V Solar")
  - color (for all categories, e.g. "Matte Black")
  - warranty (for Mobiles, Accessories & Electronics/Solar, e.g. "1 Year Warranty")`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              subcategory: { type: Type.STRING },
              description: { type: Type.STRING },
              specs: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              mrp: { type: Type.INTEGER },
              discountPercent: { type: Type.INTEGER },
              qrDiscountPercent: { type: Type.INTEGER },
              ramStorage: { type: Type.STRING },
              battery: { type: Type.STRING },
              size: { type: Type.STRING },
              ageGroup: { type: Type.STRING },
              material: { type: Type.STRING },
              wattageCapacity: { type: Type.STRING },
              compatibility: { type: Type.STRING },
              color: { type: Type.STRING },
              warranty: { type: Type.STRING },
            },
            required: [
              'title',
              'category',
              'subcategory',
              'description',
              'specs',
              'mrp',
              'discountPercent',
              'qrDiscountPercent',
            ],
          },
        },
      });

      const parsed = JSON.parse(rawText || '{}') as Record<string, unknown>;

      const category = sanitizeCategory(String(parsed.category || 'Accessories'));
      const mrp = Math.max(50, Math.round(Number(parsed.mrp) || 999));
      const discountPercent = Math.min(
        70,
        Math.max(0, Math.round(Number(parsed.discountPercent) || 15)),
      );
      const price = Math.round(mrp * (1 - discountPercent / 100));
      const qrDiscountPercent = Math.min(
        25,
        Math.max(5, Math.round(Number(parsed.qrDiscountPercent) || 10)),
      );

      const attributes: Record<string, string> = {};
      for (const k of [
        'ramStorage',
        'battery',
        'size',
        'ageGroup',
        'material',
        'wattageCapacity',
        'compatibility',
        'color',
        'warranty',
      ]) {
        const val = parsed[k];
        if (typeof val === 'string' && val.trim()) {
          attributes[k] = val.trim();
        }
      }

      res.json({
        suggestion: {
          title: String(parsed.title || 'Smart Electronic Item'),
          category,
          subcategory: String(parsed.subcategory || 'Bluetooth'),
          description: String(
            parsed.description ||
              'Quality tested product available at Ravi Mobile & Electronic.',
          ),
          specs:
            Array.isArray(parsed.specs) && parsed.specs.length > 0
              ? parsed.specs.slice(0, 5).map(String)
              : ['Tested Quality', 'Store Warranty Available'],
          attributes,
          mrp,
          price,
          discountPercent,
          qrDiscountPercent,
        },
      });
    } catch (err) {
      console.error('Gemini Vision analyze error:', err);
      res.json({
        unavailable: true,
        message:
          'AI auto-fill is busy right now, you can still fill details manually and save',
      });
    }
  });

  // --- Admin Products CRUD & Featured Priority ---
  app.post('/api/admin/products', requireAdminAuth, async (req, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      const category = sanitizeCategory(String(req.body?.category || ''));
      const subcategory = String(req.body?.subcategory || 'Android').trim();
      const description = String(req.body?.description || '').trim();
      const specs = Array.isArray(req.body?.specs)
        ? req.body.specs.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      const rawAttrs =
        req.body?.attributes && typeof req.body.attributes === 'object'
          ? (req.body.attributes as Record<string, unknown>)
          : {};
      const attributes: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawAttrs)) {
        if (typeof v === 'string' && v.trim()) {
          attributes[k] = v.trim();
        }
      }

      const mrp = Math.max(1, Math.round(Number(req.body?.mrp) || 0));
      const price = Math.max(1, Math.round(Number(req.body?.price) || mrp));
      const discountPercent = Math.max(
        0,
        Math.min(90, Math.round(((mrp - price) / mrp) * 100)),
      );
      const qrDiscountPercent = Math.min(
        25,
        Math.max(5, Math.round(Number(req.body?.qrDiscountPercent) || 10)),
      );
      const isFeatured = Boolean(req.body?.isFeatured);
      const featuredPriority = Math.max(
        1,
        Math.round(Number(req.body?.featuredPriority) || 10),
      );

      if (!title || !mrp || !price) {
        res.status(400).json({ error: 'Title, MRP, and Price are required.' });
        return;
      }

      const images = normalizeServerProductImages(
        req.body?.images,
        req.body?.imageUrl,
      );
      const colors = normalizeProductColorsInput(req.body?.colors);

      const db = await refreshFromSupabase();
      const draftProduct: Product = {
        id: 'pending',
        title,
        category,
        subcategory,
        description:
          description || 'Available at Ravi Mobile & Electronic, Pondi Kala.',
        specs: specs.length > 0 ? specs : ['Genuine Product'],
        attributes,
        mrp,
        price,
        discountPercent,
        qrDiscountPercent,
        imageUrl: images[0] || 'svg:generic',
        images,
        ...(colors.length > 0 ? { colors } : {}),
        inStock: req.body?.inStock !== false,
        isFeatured,
        featuredPriority,
        createdAt: new Date().toISOString(),
      };

      const saved = await insertProductToSupabase(draftProduct, db);
      broadcastEvent('product:created', saved);
      res.status(201).json({ product: saved });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save product.';
      res.status(400).json({ error: msg });
    }
  });

  app.patch('/api/admin/products/:id', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const product = db.products.find((p) => p.id === req.params.id);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (typeof req.body?.title === 'string' && req.body.title.trim()) {
        product.title = req.body.title.trim();
      }
      if (typeof req.body?.category === 'string') {
        product.category = sanitizeCategory(req.body.category);
      }
      if (typeof req.body?.subcategory === 'string' && req.body.subcategory.trim()) {
        product.subcategory = req.body.subcategory.trim();
      }
      if (typeof req.body?.description === 'string') {
        product.description = req.body.description.trim();
      }
      if (Array.isArray(req.body?.specs)) {
        product.specs = req.body.specs.map((s: unknown) => String(s).trim()).filter(Boolean);
      }
      if (req.body?.attributes && typeof req.body.attributes === 'object') {
        const cleaned: Record<string, string> = {};
        for (const [k, v] of Object.entries(req.body.attributes as Record<string, unknown>)) {
          if (typeof v === 'string' && v.trim()) cleaned[k] = v.trim();
        }
        product.attributes = cleaned;
      }
      if (typeof req.body?.mrp === 'number' && req.body.mrp > 0) {
        product.mrp = Math.round(req.body.mrp);
      }
      if (typeof req.body?.price === 'number' && req.body.price > 0) {
        product.price = Math.round(req.body.price);
      }
      product.discountPercent = Math.max(
        0,
        Math.min(90, Math.round(((product.mrp - product.price) / product.mrp) * 100)),
      );
      if (typeof req.body?.qrDiscountPercent === 'number') {
        product.qrDiscountPercent = Math.min(
          25,
          Math.max(5, Math.round(req.body.qrDiscountPercent)),
        );
      }
      if (Array.isArray(req.body?.images)) {
        const nextImages = normalizeServerProductImages(
          req.body.images,
          req.body?.imageUrl,
        );
        product.images = nextImages;
        product.imageUrl = nextImages[0] || 'svg:generic';
      } else if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()) {
        const nextImages = normalizeServerProductImages(
          [req.body.imageUrl],
          req.body.imageUrl,
        );
        product.images = nextImages;
        product.imageUrl = nextImages[0] || 'svg:generic';
      }
      if (req.body?.colors !== undefined) {
        const nextColors = normalizeProductColorsInput(req.body.colors);
        product.colors = nextColors.length > 0 ? nextColors : undefined;
      }
      if (typeof req.body?.inStock === 'boolean') {
        product.inStock = req.body.inStock;
      }
      if (typeof req.body?.isFeatured === 'boolean') {
        product.isFeatured = req.body.isFeatured;
      }
      if (typeof req.body?.featuredPriority === 'number') {
        product.featuredPriority = Math.max(
          1,
          Math.round(req.body.featuredPriority),
        );
      }
      const updated = await updateProductInSupabase(product, db);
      broadcastEvent('product:updated', updated);
      res.json({ product: updated });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/admin/products/:id', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const exists = db.products.some((p) => p.id === req.params.id);
      if (!exists) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      await deleteProductFromSupabase(req.params.id, db);
      broadcastEvent('product:deleted', { id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Analytics Endpoint (7D, 30D, 6M, 1Y) ---
  app.get('/api/admin/analytics', requireAdminAuth, async (req, res) => {
    try {
      const range = String(req.query.range || '30D').toUpperCase();
      const db = await refreshFromSupabase();
    const now = Date.now();

    let daysBack = 30;
    let bucketMode: 'day' | 'week' | 'month' = 'day';
    let bucketCount = 6;
    if (range === '7D') {
      daysBack = 7;
      bucketMode = 'day';
      bucketCount = 7;
    } else if (range === '30D') {
      daysBack = 30;
      bucketMode = 'week';
      bucketCount = 5;
    } else if (range === '6M') {
      daysBack = 180;
      bucketMode = 'month';
      bucketCount = 6;
    } else if (range === '1Y') {
      daysBack = 365;
      bucketMode = 'month';
      bucketCount = 12;
    }

    const cutoffMs = now - daysBack * 24 * 60 * 60 * 1000;
    const recentOrders = db.orders.filter(
      (o) =>
        o.status !== 'Cancelled' &&
        new Date(o.createdAt).getTime() >= cutoffMs,
    );
    const recentOffline = db.offlineSales.filter(
      (s) => new Date(s.createdAt).getTime() >= cutoffMs,
    );

    const totalRevenue =
      recentOrders.reduce((sum, o) => sum + o.totalAmount, 0) +
      recentOffline.reduce((sum, s) => sum + s.finalPayable, 0);
    const ordersCount = recentOrders.length + recentOffline.length;
    const qrDiscountsGiven =
      recentOrders.reduce((sum, o) => sum + o.qrDiscountAmount, 0) +
      recentOffline.reduce((sum, s) => sum + s.discountAmount, 0);

    // Build chronological buckets
    const buckets: { label: string; revenue: number; count: number }[] = [];
    for (let i = bucketCount - 1; i >= 0; i--) {
      let startMs = 0;
      let endMs = 0;
      let label = '';

      if (bucketMode === 'day') {
        const d = new Date(now - i * 24 * 60 * 60 * 1000);
        d.setHours(0, 0, 0, 0);
        startMs = d.getTime();
        endMs = startMs + 24 * 60 * 60 * 1000;
        label = d.toLocaleDateString('en-IN', { weekday: 'short' });
      } else if (bucketMode === 'week') {
        endMs = now - i * 6 * 24 * 60 * 60 * 1000;
        startMs = endMs - 6 * 24 * 60 * 60 * 1000;
        const d = new Date(endMs);
        label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      } else {
        const d = new Date();
        d.setDate(1);
        d.setHours(0, 0, 0, 0);
        d.setMonth(d.getMonth() - i);
        startMs = d.getTime();
        const nextMonth = new Date(d);
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        endMs = nextMonth.getTime();
        label = d.toLocaleDateString('en-IN', { month: 'short' });
      }

      const bucketRev =
        recentOrders
          .filter((o) => {
            const t = new Date(o.createdAt).getTime();
            return t >= startMs && t < endMs;
          })
          .reduce((s, o) => s + o.totalAmount, 0) +
        recentOffline
          .filter((o) => {
            const t = new Date(o.createdAt).getTime();
            return t >= startMs && t < endMs;
          })
          .reduce((s, o) => s + o.finalPayable, 0);

      const bucketCnt =
        recentOrders.filter((o) => {
          const t = new Date(o.createdAt).getTime();
          return t >= startMs && t < endMs;
        }).length +
        recentOffline.filter((o) => {
          const t = new Date(o.createdAt).getTime();
          return t >= startMs && t < endMs;
        }).length;

      buckets.push({ label, revenue: bucketRev, count: bucketCnt });
    }

    res.json({
      range,
      totalRevenue,
      ordersCount,
      qrDiscountsGiven,
      totalProducts: db.products.length,
      activePincodes: db.pincodes.filter((p) => p.isActive).length,
      loyaltyUsersCount: db.customers.length,
      activeQrCardsCount: db.customers.filter((c) => c.isActive !== false).length,
      series: buckets,
    });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin QR Card, Customer Account & Wallet Controller ---
  app.get('/api/admin/customers', requireAdminAuth, async (req, res) => {
    try {
      const q = String(req.query.q || '').trim().toLowerCase();
      const db = await refreshFromSupabase();
      let list = db.customers;
      if (q) {
        list = list.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.mobile.includes(q) ||
            (c.username || '').toLowerCase().includes(q) ||
            (c.address || '').toLowerCase().includes(q) ||
            c.qrId.toLowerCase().includes(q) ||
            c.referralCode.toLowerCase().includes(q),
        );
      }
      const sorted = [...list].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      res.json({ customers: sorted });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/customers', requireAdminAuth, async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const mobile = String(req.body?.mobile || '').replace(/\D/g, '');
      const address = String(req.body?.address || '').trim();
      const username = String(req.body?.username || '').trim().toLowerCase();
      const walletBalance = Math.max(
        0,
        Math.round(Number(req.body?.walletBalance) || 0),
      );
      const points = Math.max(0, Math.round(Number(req.body?.points) || 50));
      const tierPercent = Math.min(
        25,
        Math.max(5, Math.round(Number(req.body?.tierPercent) || 5)),
      );

      if (!name || name.length < 2) {
        res.status(400).json({ error: 'Customer name is required.' });
        return;
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        res
          .status(400)
          .json({ error: 'Valid 10-digit mobile number is required.' });
        return;
      }

      const db = await refreshFromSupabase();
      const existing = db.customers.find((c) => c.mobile === mobile);
      if (existing) {
        res
          .status(409)
          .json({ error: `Customer already exists with QR ID ${existing.qrId}.` });
        return;
      }

      db.nextCustomerNumber += 1;
      const newCustomer: Customer = {
        id: crypto.randomUUID(),
        name,
        mobile,
        ...(username ? { username } : {}),
        ...(address ? { address } : {}),
        qrId: generateUniqueQrId(db.customers),
        referralCode: generateUniqueReferralCode(db.customers),
        points,
        walletBalance,
        tierPercent,
        visitsCount: 0,
        totalSavings: 0,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      const saved = await upsertCustomerInSupabase(newCustomer, db);
      res.status(201).json({ customer: saved });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/customers/:id/reset-password', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const customer = db.customers.find((c) => c.id === req.params.id);
      if (!customer) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      const newPassword = String(req.body?.newPassword || '').trim();
      if (!newPassword || newPassword.length < 4 || newPassword.length > 64) {
        res.status(400).json({
          error: 'New password must be at least 4 characters long.',
        });
        return;
      }
      const newHash = hashPin(newPassword);
      const saved = await upsertCustomerInSupabase(customer, db, newHash);
      broadcastEvent('customer:updated', saved);
      res.json({
        ok: true,
        customer: saved,
        message: `Password updated for ${saved.name}.`,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/admin/customers/:id', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const customer = db.customers.find((c) => c.id === req.params.id);
      if (!customer) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      if (typeof req.body?.walletDelta === 'number') {
        customer.walletBalance = Math.max(
          0,
          Math.round((customer.walletBalance || 0) + req.body.walletDelta),
        );
      } else if (typeof req.body?.walletBalance === 'number') {
        customer.walletBalance = Math.max(0, Math.round(req.body.walletBalance));
      }
      if (typeof req.body?.pointsDelta === 'number') {
        customer.points = Math.max(
          0,
          Math.round((customer.points || 0) + req.body.pointsDelta),
        );
      } else if (typeof req.body?.points === 'number') {
        customer.points = Math.max(0, Math.round(req.body.points));
      }
      if (typeof req.body?.tierPercent === 'number') {
        customer.tierPercent = Math.min(
          25,
          Math.max(5, Math.round(req.body.tierPercent)),
        );
      }
      if (typeof req.body?.isActive === 'boolean') {
        customer.isActive = req.body.isActive;
      }
      const saved = await upsertCustomerInSupabase(customer, db);
      broadcastEvent('customer:updated', saved);
      res.json({ customer: saved });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/admin/customers/:id', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const exists = db.customers.some((c) => c.id === req.params.id);
      if (!exists) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      await deleteCustomerFromSupabase(req.params.id, db);
      broadcastEvent('customer:deleted', { id: req.params.id });
      res.json({ ok: true, id: req.params.id });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Pincode Manager ---
  app.post('/api/admin/pincodes', requireAdminAuth, async (req, res) => {
    try {
      const pincode = normalizePincode(req.body?.pincode);
      const villageName =
        String(req.body?.villageName || '').trim() || 'Local Service Area';
      const district: 'Shahdol' | 'Umaria' =
        req.body?.district === 'Umaria' ? 'Umaria' : 'Shahdol';
      const deliveryCharge = Math.max(
        0,
        Math.round(Number(req.body?.deliveryCharge) || 0),
      );
      const estimatedDeliveryTime =
        String(req.body?.estimatedDeliveryTime || '').trim() ||
        DEFAULT_ESTIMATED_DELIVERY_TIME;
      const isActive = req.body?.isActive !== false;

      if (!/^\d{6}$/.test(pincode)) {
        res
          .status(400)
          .json({ error: 'Valid 6-digit Pincode is required.' });
        return;
      }

      const db = await refreshFromSupabase();
      const existing = db.pincodes.find(
        (p) => normalizePincode(p.pincode) === pincode,
      );
      if (existing) {
        res.status(409).json({ error: `Pincode ${pincode} is already added.` });
        return;
      }

      const saved = await insertPincodeToSupabase(
        {
          pincode,
          villageName,
          district,
          deliveryCharge,
          estimatedDeliveryTime,
          isActive,
          createdAt: new Date().toISOString(),
        },
        db,
      );
      broadcastEvent('pincodes:updated', db.pincodes);
      res.status(201).json({ pincode: saved });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/admin/pincodes/:id', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const target = db.pincodes.find((p) => p.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Pincode not found.' });
        return;
      }
      if (req.body?.pincode !== undefined) {
        const nextPin = normalizePincode(req.body.pincode);
        if (!/^\d{6}$/.test(nextPin)) {
          res.status(400).json({ error: 'Valid 6-digit Pincode is required.' });
          return;
        }
        const conflict = db.pincodes.find(
          (p) => p.id !== target.id && normalizePincode(p.pincode) === nextPin,
        );
        if (conflict) {
          res.status(409).json({ error: `Pincode ${nextPin} already exists.` });
          return;
        }
        target.pincode = nextPin;
      }
      if (typeof req.body?.isActive === 'boolean') {
        target.isActive = req.body.isActive;
      }
      if (req.body?.deliveryCharge !== undefined) {
        target.deliveryCharge = Math.max(
          0,
          Math.round(Number(req.body.deliveryCharge) || 0),
        );
      }
      if (typeof req.body?.villageName === 'string') {
        target.villageName = req.body.villageName.trim() || 'Local Service Area';
      }
      if (req.body?.district === 'Umaria' || req.body?.district === 'Shahdol') {
        target.district = req.body.district;
      }
      if (typeof req.body?.estimatedDeliveryTime === 'string') {
        target.estimatedDeliveryTime =
          req.body.estimatedDeliveryTime.trim() ||
          DEFAULT_ESTIMATED_DELIVERY_TIME;
      }
      const updated = await updatePincodeInSupabase(target, db);
      broadcastEvent('pincodes:updated', db.pincodes);
      res.json({ pincode: updated });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/admin/pincodes/:id', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const exists = db.pincodes.some((p) => p.id === req.params.id);
      if (!exists) {
        res.status(404).json({ error: 'Pincode not found.' });
        return;
      }
      await deletePincodeFromSupabase(req.params.id, db);
      broadcastEvent('pincodes:updated', db.pincodes);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Orders, AI Fraud Shield & Live Status Updater ---
  app.get('/api/admin/orders', requireAdminAuth, async (_req, res) => {
    try {
      const db = await refreshFromSupabase();
      const enriched = db.orders.map((ord) => ({
        ...ord,
        fraudAnalysis:
          ord.fraudAnalysis ??
          evaluateOrderFraud(ord, db.orders, db.customers),
      }));
      res.json({ orders: enriched });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/orders/:id/fraud-check', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const baseEval = evaluateOrderFraud(order, db.orders, db.customers);
      const sameMobileHistory = db.orders.filter(
        (o) => o.id !== order.id && o.mobile === order.mobile,
      );

      try {
        const { text: rawText } = await generateGeminiWithFallback({
          contents: `Evaluate e-commerce COD/UPI order fraud risk for a local electronics store in Pondi Kala (Beohari, Shahdol, MP).
Order Summary:
- Order: ${order.orderNumber}, Payment: ${order.paymentMethod}, Subtotal: ₹${order.subtotal}, Total: ₹${order.totalAmount}
- Customer Name: ${order.customerName}, Mobile: ${order.mobile}
- Address: ${order.address}, Pincode: ${order.pincode} (${order.villageName})
- QR Code Used: ${order.qrCodeUsed || 'None'}, QR Discount: ₹${order.qrDiscountAmount}
- Past Orders from Same Mobile: ${sameMobileHistory.length}
- Rule Engine Flags: ${baseEval.reasons.join('; ')}

Return JSON:
- riskLevel: "Safe" or "High Risk Alert"
- score: integer 0-100
- reasons: array of 1-3 short plain-English/Hinglish bullet reasons for the shop owner.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                riskLevel: { type: Type.STRING },
                score: { type: Type.INTEGER },
                reasons: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['riskLevel', 'score', 'reasons'],
            },
          },
        });

        const parsed = JSON.parse(rawText || '{}') as {
          riskLevel?: string;
          score?: number;
          reasons?: string[];
        };

        const riskLevel: OrderFraudAnalysis['riskLevel'] =
          parsed.riskLevel === 'High Risk Alert' || baseEval.score >= 40
            ? 'High Risk Alert'
            : 'Safe';
        const analysis: OrderFraudAnalysis = {
          riskLevel,
          score: Math.min(
            100,
            Math.max(0, Math.round(Number(parsed.score) || baseEval.score)),
          ),
          reasons:
            Array.isArray(parsed.reasons) && parsed.reasons.length > 0
              ? parsed.reasons.slice(0, 3).map(String)
              : baseEval.reasons,
          aiReviewed: true,
          evaluatedAt: new Date().toISOString(),
        };
        order.fraudAnalysis = analysis;
      } catch {
        order.fraudAnalysis = { ...baseEval, aiReviewed: true };
      }

      const updated = await updateOrderInSupabase(order, db);
      broadcastEvent('order:updated', updated);
      res.json({ order: updated });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/admin/orders/:id/status', requireAdminAuth, async (req, res) => {
    try {
      const status = String(req.body?.status || '') as OrderStatus;
      if (status !== 'Cancelled' && !ORDER_STATUS_STEPS.includes(status)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }
      const db = await refreshFromSupabase();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const prevStatus = order.status;
      order.status = status;
      order.updatedAt = new Date().toISOString();

      if (status === 'Cancelled' && prevStatus !== 'Cancelled') {
        for (const item of order.items) {
          const prod = db.products.find((p) => p.id === item.productId);
          if (prod && !prod.inStock) {
            prod.inStock = true;
            const savedProd = await updateProductInSupabase(prod, db);
            broadcastEvent('product:updated', savedProd);
          }
        }
      }

      const updated = await updateOrderInSupabase(order, db);

      broadcastEvent('order:updated', updated);
      res.json({ order: updated });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/admin/orders/:id', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      await deleteOrderFromSupabase(order.id, db);
      broadcastEvent('order:deleted', { id: order.id });
      res.json({ ok: true, id: order.id });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Bill / Invoice Editor ---
  app.patch('/api/admin/orders/:id/bill', requireAdminAuth, async (req, res) => {
    try {
      const db = await refreshFromSupabase();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order / Bill not found.' });
        return;
      }

      if (typeof req.body?.customerName === 'string' && req.body.customerName.trim()) {
        order.customerName = req.body.customerName.trim();
      }
      if (typeof req.body?.address === 'string' && req.body.address.trim()) {
        order.address = req.body.address.trim();
      }
      if (req.body?.paymentMethod === 'COD' || req.body?.paymentMethod === 'UPI') {
        order.paymentMethod = req.body.paymentMethod;
      }

      const rawItems = Array.isArray(req.body?.items) ? req.body.items : order.items;
      const cleanedItems: Order['items'] = rawItems
        .map((item: Record<string, unknown>, idx: number) => ({
          productId: String(item?.productId || `custom-${idx + 1}`),
          title: String(item?.title || 'Store Item').trim() || 'Store Item',
          price: Math.max(0, Math.round(Number(item?.price) || 0)),
          quantity: Math.max(1, Math.min(100, Math.round(Number(item?.quantity) || 1))),
          qrDiscountPercent: Math.min(
            25,
            Math.max(0, Math.round(Number(item?.qrDiscountPercent) || 0)),
          ),
          imageUrl: String(item?.imageUrl || 'svg:generic'),
        }))
        .filter((i: Order['items'][number]) => i.title.length > 0);

      if (cleanedItems.length === 0) {
        res.status(400).json({ error: 'Bill must contain at least one item.' });
        return;
      }

      order.items = cleanedItems;
      order.subtotal = cleanedItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
      );

      const computedQrDiscount = order.qrCodeUsed
        ? cleanedItems.reduce(
            (sum, item) =>
              sum +
              Math.round(
                (item.price * item.quantity * (item.qrDiscountPercent || 0)) / 100,
              ),
            0,
          )
        : 0;
      order.qrDiscountAmount =
        typeof req.body?.qrDiscountAmount === 'number'
          ? Math.max(0, Math.round(req.body.qrDiscountAmount))
          : computedQrDiscount;

      if (typeof req.body?.extraDiscount === 'number') {
        order.extraDiscount = Math.max(0, Math.round(req.body.extraDiscount));
      }
      if (typeof req.body?.deliveryCharge === 'number') {
        order.deliveryCharge = Math.max(0, Math.round(req.body.deliveryCharge));
      }

      order.totalAmount = Math.max(
        0,
        order.subtotal -
          order.qrDiscountAmount -
          (order.pointsRedeemed || 0) -
          (order.walletRedeemed || 0) -
          (order.extraDiscount || 0) +
          (order.deliveryCharge || 0),
      );
      order.updatedAt = new Date().toISOString();

      const updated = await updateOrderInSupabase(order, db);
      broadcastEvent('order:updated', updated);
      res.json({ order: updated });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin Offline Shop QR Billing (Auto-generates Bill #RME-XXXX + Updates Tier & Analytics) ---
  app.post('/api/admin/offline-sale', requireAdminAuth, async (req, res) => {
    try {
      const qrId = String(req.body?.qrId || '').trim().toUpperCase();
      const amount = Math.max(1, Math.round(Number(req.body?.amount) || 0));
      const itemTitle =
        String(req.body?.itemName || '').trim() ||
        'In-Store Counter Purchase (QR Loyalty Bill)';
      const db = await refreshFromSupabase();
      const customer = db.customers.find(
        (c) =>
          c.qrId.toUpperCase() === qrId ||
          c.mobile === qrId ||
          c.referralCode.toUpperCase() === qrId,
      );
      if (!customer) {
        res.status(404).json({ error: 'Customer QR ID not found.' });
        return;
      }
      if (customer.isActive === false) {
        res.status(403).json({
          error:
            'This Loyalty QR Card is currently blocked. Unblock it in Card tab first.',
        });
        return;
      }

      const requestedPct = Number(req.body?.discountPercent);
      const discountPercent = Math.min(
        25,
        Math.max(5, Math.round(requestedPct || customer.tierPercent || 5)),
      );

      const discountAmount = Math.round((amount * discountPercent) / 100);
      const finalPayable = Math.max(0, amount - discountAmount);
      const earnedPoints = Math.max(5, Math.round(finalPayable * 0.02));

      customer.visitsCount = (customer.visitsCount || 0) + 1;
      customer.totalSavings = (customer.totalSavings || 0) + discountAmount;
      customer.tierPercent = getLoyaltyTierInfo(
        customer.visitsCount,
        db.settings.loyaltyTiers,
      ).percent;
      customer.points += earnedPoints;

      const savedCustomer = await upsertCustomerInSupabase(customer, db);

      const orderNumber = `RME-${db.nextOrderNumber}`;
      db.nextOrderNumber += 1;
      const now = new Date().toISOString();

      const counterOrder = await insertOrderToSupabase(
        {
          orderNumber,
          customerId: savedCustomer.id,
          customerName: savedCustomer.name,
          mobile: savedCustomer.mobile,
          address: 'In-Store Counter Purchase, Main Road, Pondi Kala',
          pincode: '484774',
          villageName: 'Store Counter · Pondi Kala',
          items: [
            {
              productId: 'counter-sale',
              title: itemTitle,
              price: amount,
              quantity: 1,
              qrDiscountPercent: discountPercent,
              imageUrl: 'svg:generic',
            },
          ],
          subtotal: amount,
          qrCodeUsed: savedCustomer.qrId,
          qrDiscountAmount: discountAmount,
          pointsRedeemed: 0,
          walletRedeemed: 0,
          extraDiscount: 0,
          deliveryCharge: 0,
          totalAmount: finalPayable,
          paymentMethod: req.body?.paymentMethod === 'UPI' ? 'UPI' : 'COD',
          status: 'Delivered',
          fraudAnalysis: {
            riskLevel: 'Safe',
            score: 0,
            reasons: ['In-store counter QR billing verified by proprietor'],
            evaluatedAt: now,
          },
          createdAt: now,
          updatedAt: now,
        },
        db,
      );

      broadcastEvent('customer:updated', savedCustomer);
      broadcastEvent('order:created', counterOrder);

      res.json({
        customer: savedCustomer,
        order: counterOrder,
        billSummary: {
          orderNumber,
          originalAmount: amount,
          discountPercent,
          discountAmount,
          finalPayable,
          earnedPoints,
        },
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Admin 1-Click Full Store Backup & Emergency Restore ---
  app.get('/api/admin/backup', requireAdminAuth, async (_req, res) => {
    try {
      const db = await refreshFromSupabase();
      const snapshot = buildBackupSnapshot({
        settings: db.settings,
        categoryTaxonomy: db.categoryTaxonomy,
        products: db.products,
        pincodes: db.pincodes,
        customers: db.customers,
        orders: db.orders,
        reviews: db.reviews,
        offlineSales: db.offlineSales,
        nextCustomerNumber: db.nextCustomerNumber,
        nextOrderNumber: db.nextOrderNumber,
      });
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="ravi-mobile-backup-${dateStr}.json"`,
      );
      res.setHeader('Cache-Control', 'no-store');
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/restore', requireAdminAuth, async (req, res) => {
    try {
      const normalized = validateAndNormalizeBackupPayload(req.body);
      const { db, restored } = await restoreStoreBackupToSupabase(normalized);
      broadcastEvent('settings:updated', db.settings);
      broadcastEvent('store:restored', restored);
      res.json({
        ok: true,
        restored,
        settings: db.settings,
        categoryTaxonomy: db.categoryTaxonomy,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to restore store backup.';
      const status =
        /invalid|backup|json/i.test(message) ? 400 : 500;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const publicDir = path.resolve(process.cwd(), 'public');
    app.use(express.static(publicDir, { index: false }));
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ravi Mobile & Electronic server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
