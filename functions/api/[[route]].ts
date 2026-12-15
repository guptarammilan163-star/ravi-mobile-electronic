import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_LOYALTY_TIERS,
  DEFAULT_REPAIR_BANNER_SETTINGS,
  DEFAULT_REPAIR_PARTS,
  ORDER_STATUS_STEPS,
  getLoyaltyTierInfo,
  type CategoryTaxonomy,
  type Customer,
  type LoyaltyTierConfig,
  type OfflineSale,
  type Order,
  type OrderFraudAnalysis,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type RepairPartConfig,
  type RepairPartKey,
  type ServicePincode,
  type StoreSettings,
} from '../../src/types.ts';
import { SEED_PRODUCTS } from '../../src/lib/seed-products.ts';
import {
  mapCustomerRow,
  mapOrderRow,
  mapPincodeRow,
  mapProductRow,
  mapSettingsRow,
  sanitizeCategory,
  type AdminLockoutMeta,
  type CustomerExtraMeta,
  type PendingOtpMeta,
  type ProductExtraMeta,
  type StoreSettingsMetaJson,
} from '../../src/lib/supabase-mappers.ts';

export interface CloudflareEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  GEMINI_API_KEY?: string;
  ADMIN_PIN?: string;
  ADMIN_PASSCODE?: string;
  ADMIN_SESSION_SECRET?: string;
  OTP_SECRET?: string;
}

export interface PagesEventContext {
  request: Request;
  env: CloudflareEnv;
  params: Record<string, string | string[]>;
  waitUntil: (promise: Promise<unknown>) => void;
}

interface EdgeStoreState {
  settings: StoreSettings;
  categoryTaxonomy: CategoryTaxonomy[];
  products: Product[];
  pincodes: ServicePincode[];
  customers: Customer[];
  orders: Order[];
  offlineSales: OfflineSale[];
  adminPinHash: string | null;
  adminLockout: AdminLockoutMeta;
  nextCustomerNumber: number;
  nextOrderNumber: number;
  customerExtras: Record<string, CustomerExtraMeta>;
  productExtras: Record<string, ProductExtraMeta>;
  pendingOtps: Record<string, PendingOtpMeta>;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function sanitizeSupabaseUrl(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
    .replace(/\/+$/, '');
}

function getSupabaseHostname(env: CloudflareEnv): string | undefined {
  const url = sanitizeSupabaseUrl(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
  if (!url) return undefined;
  try {
    return new URL(url).hostname || undefined;
  } catch {
    return url.slice(0, 60);
  }
}

class ApiError extends Error {
  status: number;
  code?: string;
  hint?: string;
  hostname?: string;

  constructor(
    message: string,
    status = 500,
    code?: string,
    hint?: string,
    hostname?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.hint = hint;
    this.hostname = hostname;
  }
}

interface ExtractedError {
  status: number;
  error: string;
  code?: string;
  hint?: string;
  hostname?: string;
}

function extractEdgeError(err: unknown, fallbackHost?: string): ExtractedError {
  if (err instanceof ApiError) {
    const host = err.hostname || fallbackHost;
    const msg =
      host && !err.message.includes(host)
        ? `${err.message} [Supabase host: ${host}]`
        : err.message;
    return {
      status: err.status,
      error: msg,
      ...(err.code ? { code: err.code } : {}),
      ...(err.hint ? { hint: err.hint } : {}),
      ...(host ? { hostname: host } : {}),
    };
  }

  let rawMsg = '';
  let code: string | undefined;
  let details = '';
  let rawHint = '';

  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    rawMsg =
      typeof obj.message === 'string' && obj.message.trim()
        ? obj.message.trim()
        : err instanceof Error && err.message
        ? err.message
        : '';
    code =
      typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim() : undefined;
    details =
      typeof obj.details === 'string' && obj.details.trim() ? obj.details.trim() : '';
    rawHint =
      typeof obj.hint === 'string' && obj.hint.trim() ? obj.hint.trim() : '';
  } else if (typeof err === 'string' && err.trim()) {
    rawMsg = err.trim();
  }

  if (rawMsg || code) {
    let friendly = rawMsg || `Database error (${code})`;
    let hint = rawHint || undefined;
    const combined = `${rawMsg} ${details}`;

    if (/1016|origin dns|<!doctype|<html|fetch failed|enotfound|getaddrinfo/i.test(combined)) {
      friendly = `Cloudflare Error 1016 / DNS error connecting to Supabase host "${fallbackHost || 'unknown'}".`;
      code = code || 'CLOUDFLARE_1016_DNS';
      hint =
        hint ||
        `Verify SUPABASE_URL in Cloudflare Pages Environment Variables points to your active https://<project-ref>.supabase.co URL (currently resolving host: ${fallbackHost || 'unset'}).`;
    } else if (code === '42P01') {
      friendly = `Required Supabase table is missing (${rawMsg}).`;
      hint =
        hint ||
        'Ensure tables store_settings, products, service_pincodes, customers, and orders exist in Supabase.';
    } else if (code === '42703' || code === 'PGRST204') {
      friendly = `Supabase table column mismatch (${rawMsg}).`;
      hint = hint || 'Verify all required columns exist in your Supabase table schema.';
    } else if (code === '42501') {
      friendly = `Supabase permission/RLS blocked this operation (${rawMsg}).`;
      hint =
        hint ||
        'Set SUPABASE_SERVICE_ROLE_KEY in Cloudflare Pages environment variables or update RLS policies.';
    } else if (code === '23505') {
      friendly = `Duplicate record conflict (${details || rawMsg}).`;
    } else if (code === 'PGRST301' || /invalid api key|jwt/i.test(rawMsg)) {
      friendly = `Invalid Supabase API key or JWT (${rawMsg}).`;
      hint =
        hint ||
        'Verify SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY in Cloudflare Pages environment variables.';
    } else if (details && !friendly.includes(details)) {
      friendly = `${friendly} (${details})`;
    }

    if (fallbackHost && !friendly.includes(fallbackHost)) {
      friendly = `${friendly} [Supabase host: ${fallbackHost}]`;
    }

    return {
      status: 500,
      error: friendly,
      ...(code ? { code } : {}),
      ...(hint ? { hint } : {}),
      ...(fallbackHost ? { hostname: fallbackHost } : {}),
    };
  }

  return {
    status: 500,
    error: fallbackHost
      ? `Unexpected backend error while calling Supabase host "${fallbackHost}".`
      : 'Unexpected backend error occurred while processing the request.',
    ...(fallbackHost ? { hostname: fallbackHost } : {}),
  };
}

function throwSupabaseError(
  contextLabel: string,
  error: unknown,
  hostname?: string,
): never {
  const extracted = extractEdgeError(error, hostname);
  throw new ApiError(
    `${contextLabel}: ${extracted.error}`,
    500,
    extracted.code,
    extracted.hint,
    extracted.hostname || hostname,
  );
}

function cloneDefaultRepairBanner() {
  return {
    ...DEFAULT_REPAIR_BANNER_SETTINGS,
    parts: DEFAULT_REPAIR_PARTS.map((p) => ({ ...p })),
  };
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return new Uint8Array(0);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  return timingSafeEqualBytes(textEncoder.encode(a), textEncoder.encode(b));
}

function generateRandomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function generateRandomOtp4(): string {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / 9000) * 9000;
  let val = 0;
  do {
    crypto.getRandomValues(arr);
    val = arr[0];
  } while (val >= limit);
  return String(1000 + (val % 9000));
}

function generateRandomDigits4(): string {
  return generateRandomOtp4();
}

async function resolveSigningSecret(env: CloudflareEnv): Promise<string> {
  const explicit = env.ADMIN_SESSION_SECRET?.trim() || env.OTP_SECRET?.trim();
  if (explicit) return explicit;
  const seedMaterial = [
    env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '',
    env.GEMINI_API_KEY?.trim() || '',
    env.ADMIN_PIN?.trim() || '',
    env.ADMIN_PASSCODE?.trim() || '',
    sanitizeSupabaseUrl(env.SUPABASE_URL || env.VITE_SUPABASE_URL),
    (env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim(),
  ]
    .filter(Boolean)
    .join('|');
  if (!seedMaterial) {
    throw new ApiError(
      'Missing environment configuration in Cloudflare Pages: configure SUPABASE_URL, SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY), and OTP_SECRET / ADMIN_SESSION_SECRET.',
      500,
      'MISSING_ENV',
      'Go to Cloudflare Pages -> Settings -> Environment variables and add SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY).',
    );
  }
  const digest = await crypto.subtle.digest(
    'SHA-256',
    textEncoder.encode(seedMaterial),
  );
  return bytesToHex(new Uint8Array(digest));
}

async function importHmacKey(
  secret: string,
  usage: ('sign' | 'verify')[],
): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usage,
  );
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await importHmacKey(secret, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

async function hashCustomerOtp(
  secret: string,
  mobile: string,
  otp: string,
): Promise<string> {
  return hmacSha256Hex(secret, `${mobile}:${otp}`);
}

async function createOtpChallengeToken(
  secret: string,
  mobile: string,
  otp: string,
): Promise<{ token: string; digest: string; issuedAt: number; expiresAt: number }> {
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 5 * 60 * 1000;
  const nonce = generateRandomHex(8);
  const digest = await hashCustomerOtp(secret, `${mobile}:${nonce}`, otp);
  const payloadBytes = textEncoder.encode(
    JSON.stringify({
      scope: 'customer-otp',
      mobile,
      nonce,
      digest,
      iat: issuedAt,
      exp: expiresAt,
    }),
  );
  const payload = base64UrlEncode(payloadBytes);
  const key = await importHmacKey(secret, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payload));
  const sig = base64UrlEncode(new Uint8Array(sigBuf));
  return {
    token: `${payload}.${sig}`,
    digest,
    issuedAt,
    expiresAt,
  };
}

async function verifyOtpChallengeToken(
  secret: string,
  token: string,
  mobile: string,
  otp: string,
): Promise<{ status: 'valid' | 'wrong_otp' | 'expired' | 'invalid' }> {
  const parts = token.split('.');
  if (parts.length !== 2) return { status: 'invalid' };
  const [payload, sig] = parts;
  try {
    const key = await importHmacKey(secret, ['verify']);
    const sigBytes = base64UrlDecode(sig);
    const validSig = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      textEncoder.encode(payload),
    );
    if (!validSig) return { status: 'invalid' };
    const parsed = JSON.parse(textDecoder.decode(base64UrlDecode(payload))) as {
      scope?: string;
      mobile?: string;
      nonce?: string;
      digest?: string;
      exp?: number;
    };
    if (
      parsed.scope !== 'customer-otp' ||
      parsed.mobile !== mobile ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.digest !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return { status: 'invalid' };
    }
    if (Date.now() > parsed.exp) {
      return { status: 'expired' };
    }
    const candidateDigest = await hashCustomerOtp(
      secret,
      `${mobile}:${parsed.nonce}`,
      otp,
    );
    if (!timingSafeEqualStrings(candidateDigest, parsed.digest)) {
      return { status: 'wrong_otp' };
    }
    return { status: 'valid' };
  } catch {
    return { status: 'invalid' };
  }
}

const isolateOtpTracker = new Map<
  string,
  { lastSentAt: number; attempts: number; lockedUntil: number }
>();

async function createPasscodeToken(secret: string): Promise<string> {
  const exp = Date.now() + 1000 * 60 * 5;
  const payloadBytes = textEncoder.encode(
    JSON.stringify({ scope: 'admin-step1', exp }),
  );
  const payload = base64UrlEncode(payloadBytes);
  const key = await importHmacKey(secret, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payload));
  const sig = base64UrlEncode(new Uint8Array(sigBuf));
  return `${payload}.${sig}`;
}

async function verifyPasscodeToken(
  secret: string,
  token: string,
): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  try {
    const key = await importHmacKey(secret, ['verify']);
    const sigBytes = base64UrlDecode(sig);
    const validSig = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      textEncoder.encode(payload),
    );
    if (!validSig) return false;
    const parsed = JSON.parse(textDecoder.decode(base64UrlDecode(payload))) as {
      scope?: string;
      exp?: number;
    };
    return (
      parsed.scope === 'admin-step1' &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

async function createAdminToken(secret: string): Promise<string> {
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  const payloadBytes = textEncoder.encode(JSON.stringify({ role: 'admin', exp }));
  const payload = base64UrlEncode(payloadBytes);
  const key = await importHmacKey(secret, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payload));
  const sig = base64UrlEncode(new Uint8Array(sigBuf));
  return `${payload}.${sig}`;
}

async function verifyAdminToken(secret: string, token: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  try {
    const key = await importHmacKey(secret, ['verify']);
    const sigBytes = base64UrlDecode(sig);
    const validSig = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      textEncoder.encode(payload),
    );
    if (!validSig) return false;
    const parsed = JSON.parse(textDecoder.decode(base64UrlDecode(payload))) as {
      role?: string;
      exp?: number;
    };
    return (
      parsed.role === 'admin' &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

async function requireAdminAuth(
  request: Request,
  env: CloudflareEnv,
): Promise<Response | null> {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Admin authentication required.' }, 401);
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const secret = await resolveSigningSecret(env);
  const ok = await verifyAdminToken(secret, token);
  if (!ok) {
    return jsonResponse({ error: 'Invalid or expired admin session.' }, 401);
  }
  return null;
}

async function hashPinPbkdf2(pin: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const iterations = 100000;
  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  return `pbkdf2$${iterations}$${bytesToHex(saltBytes)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPinEdge(pin: string, storedHash: string): Promise<boolean> {
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Math.min(200000, Math.max(1000, Number(parts[1]) || 100000));
    const saltBytes = hexToBytes(parts[2]);
    const expectedBytes = hexToBytes(parts[3]);
    if (saltBytes.length === 0 || expectedBytes.length === 0) return false;
    const baseKey = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(pin),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes as BufferSource,
        iterations,
        hash: 'SHA-256',
      },
      baseKey,
      expectedBytes.length * 8,
    );
    return timingSafeEqualBytes(new Uint8Array(bits), expectedBytes);
  }
  return false;
}

function getSupabaseClient(env: CloudflareEnv): SupabaseClient {
  const url = sanitizeSupabaseUrl(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
  const key = String(
    env.SUPABASE_SERVICE_ROLE_KEY ||
      env.SUPABASE_ANON_KEY ||
      env.VITE_SUPABASE_ANON_KEY ||
      '',
  )
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();

  if (!url || !key) {
    const missing: string[] = [];
    if (!url) missing.push('SUPABASE_URL (or VITE_SUPABASE_URL)');
    if (!key) {
      missing.push(
        'SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY (or VITE_SUPABASE_ANON_KEY)',
      );
    }
    throw new ApiError(
      `Missing Supabase configuration in Cloudflare Pages environment: ${missing.join(' and ')}.`,
      500,
      'MISSING_SUPABASE_ENV',
      'Add these variables in Cloudflare Pages -> Settings -> Environment variables and redeploy.',
    );
  }

  let hostname = '';
  try {
    const parsedUrl = new URL(url);
    hostname = parsedUrl.hostname;
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      !hostname ||
      (!hostname.includes('.') && hostname !== 'localhost') ||
      /YOUR_SUPABASE_URL|YAHAN_/i.test(url)
    ) {
      throw new Error('Invalid hostname');
    }
  } catch {
    throw new ApiError(
      `Invalid SUPABASE_URL configured (host: "${hostname || url.slice(0, 48)}"). Expected https://<project-ref>.supabase.co`,
      500,
      'INVALID_SUPABASE_URL',
      'Check SUPABASE_URL in Cloudflare Pages Environment Variables for typos, quotes, or missing https://.',
      hostname || undefined,
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function buildMetaJson(db: EdgeStoreState): StoreSettingsMetaJson {
  const now = Date.now();
  const activeOtps: Record<string, PendingOtpMeta> = {};
  for (const [mobile, entry] of Object.entries(db.pendingOtps)) {
    if (entry && entry.expiresAt > now - 60_000) {
      activeOtps[mobile] = entry;
    }
  }
  return {
    repairBanner: db.settings.repairBanner ?? cloneDefaultRepairBanner(),
    offerScheduleStart: db.settings.offerScheduleStart || '',
    offerScheduleEnd: db.settings.offerScheduleEnd || '',
    referralRewardType:
      db.settings.referralRewardType === 'wallet' ? 'wallet' : 'points',
    referralRewardFriend: db.settings.referralRewardFriend ?? 50,
    loyaltyTiers:
      db.settings.loyaltyTiers && db.settings.loyaltyTiers.length > 0
        ? db.settings.loyaltyTiers
        : DEFAULT_LOYALTY_TIERS.map((t) => ({ ...t })),
    categoryTaxonomy: db.categoryTaxonomy,
    adminPinHash: db.adminPinHash,
    adminLockout: db.adminLockout,
    offlineSales: db.offlineSales,
    nextCustomerNumber: db.nextCustomerNumber,
    nextOrderNumber: db.nextOrderNumber,
    customerExtras: db.customerExtras,
    productExtras: db.productExtras,
    pendingOtps: activeOtps,
  };
}

async function saveEdgeSettings(
  env: CloudflareEnv,
  db: EdgeStoreState,
): Promise<void> {
  const sb = getSupabaseClient(env);
  const { error } = await sb.from('store_settings').upsert(
    {
      id: 1,
      marquee_text: db.settings.offerTickerText,
      marquee_active: db.settings.offerTickerEnabled,
      hero_banner_url: db.settings.heroBannerUrl || null,
      logo_url: db.settings.logoUrl || null,
      referral_reward_amount: db.settings.referralRewardReferrer ?? 100,
      repairing_items: buildMetaJson(db),
    },
    { onConflict: 'id' },
  );
  if (error) {
    throwSupabaseError(
      'Failed saving store_settings',
      error,
      getSupabaseHostname(env),
    );
  }
}

async function loadEdgeStore(env: CloudflareEnv): Promise<EdgeStoreState> {
  const sb = getSupabaseClient(env);
  const supabaseHost = getSupabaseHostname(env);
  const [settingsRes, prodRes, pinRes, custRes, ordRes] = await Promise.all([
    sb.from('store_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('products').select('*').order('created_at', { ascending: false }),
    sb.from('service_pincodes').select('*').order('pincode', { ascending: true }),
    sb.from('customers').select('*').order('created_at', { ascending: false }),
    sb.from('orders').select('*').order('created_at', { ascending: false }),
  ]);

  if (settingsRes.error) {
    throwSupabaseError('Supabase read store_settings', settingsRes.error, supabaseHost);
  }
  if (prodRes.error) {
    throwSupabaseError('Supabase read products', prodRes.error, supabaseHost);
  }
  if (pinRes.error) {
    throwSupabaseError('Supabase read service_pincodes', pinRes.error, supabaseHost);
  }
  if (custRes.error) {
    throwSupabaseError('Supabase read customers', custRes.error, supabaseHost);
  }
  if (ordRes.error) {
    throwSupabaseError('Supabase read orders', ordRes.error, supabaseHost);
  }

  const { settings, meta } = mapSettingsRow(
    (settingsRes.data as Record<string, unknown> | null) ?? undefined,
  );
  const customerExtras: Record<string, CustomerExtraMeta> = {
    ...(meta.customerExtras ?? {}),
  };
  const productExtras: Record<string, ProductExtraMeta> = {
    ...(meta.productExtras ?? {}),
  };
  const pendingOtps: Record<string, PendingOtpMeta> = {
    ...(meta.pendingOtps ?? {}),
  };

  let productRows = (prodRes.data ?? []) as Record<string, unknown>[];
  if (productRows.length === 0) {
    const seededRows = SEED_PRODUCTS.map((p) => {
      const id = crypto.randomUUID();
      productExtras[id] = {
        attributes: p.attributes,
        featuredPriority: p.featuredPriority,
      };
      return {
        id,
        name: p.title,
        category: p.category,
        sub_category: p.subcategory,
        description: p.description,
        specs: p.specs,
        mrp: p.mrp,
        sale_price: p.price,
        qr_discount_percent: p.qrDiscountPercent,
        image_url: p.imageUrl,
        in_stock: p.inStock,
        is_featured: Boolean(p.isFeatured),
        created_at: p.createdAt,
      };
    });
    const { data: inserted, error: seedErr } = await sb
      .from('products')
      .insert(seededRows)
      .select('*');
    if (!seedErr && inserted) {
      productRows = inserted as Record<string, unknown>[];
    }
  }

  let pincodeRows = (pinRes.data ?? []) as Record<string, unknown>[];
  if (pincodeRows.length === 0) {
    const { data: insertedPins, error: pinErr } = await sb
      .from('service_pincodes')
      .insert([
        {
          id: crypto.randomUUID(),
          pincode: '484774',
          area_name: 'Pondi Kala & Beohari',
          district: 'Shahdol',
          delivery_charge: 0,
          is_active: true,
        },
      ])
      .select('*');
    if (!pinErr && insertedPins) {
      pincodeRows = insertedPins as Record<string, unknown>[];
    }
  }

  const products = productRows.map((r) =>
    mapProductRow(r, productExtras[String(r.id)]),
  );
  const pincodes = pincodeRows.map(mapPincodeRow);
  const customers = ((custRes.data ?? []) as Record<string, unknown>[]).map((r) =>
    mapCustomerRow(r, customerExtras[String(r.id)]),
  );
  const orders = ((ordRes.data ?? []) as Record<string, unknown>[]).map(mapOrderRow);

  const mergedTaxonomy: CategoryTaxonomy[] = DEFAULT_CATEGORY_TAXONOMY.map(
    (defCat) => {
      const existing = meta.categoryTaxonomy?.find(
        (c) => c.category === defCat.category,
      );
      if (!existing) {
        return {
          category: defCat.category,
          subcategories: [...defCat.subcategories],
        };
      }
      const mergedSubs = [...existing.subcategories];
      for (const sub of defCat.subcategories) {
        if (!mergedSubs.includes(sub)) mergedSubs.push(sub);
      }
      return { category: defCat.category, subcategories: mergedSubs };
    },
  );

  const db: EdgeStoreState = {
    settings,
    categoryTaxonomy: mergedTaxonomy,
    products,
    pincodes,
    customers,
    orders,
    offlineSales: meta.offlineSales ?? [],
    adminPinHash: meta.adminPinHash ?? null,
    adminLockout: meta.adminLockout ?? { attempts: 0, lockedUntil: 0 },
    nextCustomerNumber: Math.max(
      meta.nextCustomerNumber ?? 1001,
      1001 + customers.length,
    ),
    nextOrderNumber: Math.max(meta.nextOrderNumber ?? 2401, 2401 + orders.length),
    customerExtras,
    productExtras,
    pendingOtps,
  };

  if (!settingsRes.data || !meta.repairBanner) {
    await saveEdgeSettings(env, db);
  }

  return db;
}

function buildOrderItemsJsonb(order: Order) {
  return {
    lineItems: order.items,
    meta: {
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      villageName: order.villageName,
      subtotal: order.subtotal,
      qrCodeUsed: order.qrCodeUsed,
      qrDiscountAmount: order.qrDiscountAmount,
      pointsRedeemed: order.pointsRedeemed,
      walletRedeemed: order.walletRedeemed,
      extraDiscount: order.extraDiscount,
      paymentMethod: order.paymentMethod,
      fraudAnalysis: order.fraudAnalysis,
      updatedAt: order.updatedAt,
    },
  };
}

function computeOrderDiscountApplied(order: Order): number {
  return Math.max(
    0,
    Math.round(
      (Number(order.qrDiscountAmount) || 0) +
        (Number(order.pointsRedeemed) || 0) +
        (Number(order.walletRedeemed) || 0) +
        (Number(order.extraDiscount) || 0),
    ),
  );
}

async function upsertEdgeCustomer(
  env: CloudflareEnv,
  customer: Customer,
  db: EdgeStoreState,
): Promise<Customer> {
  const sb = getSupabaseClient(env);
  const id =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      customer.id,
    )
      ? customer.id
      : crypto.randomUUID();

  const ensuredQrId =
    customer.qrId?.trim() || `RME-${Math.floor(1000 + Math.random() * 9000)}`;
  const ensuredReferral =
    customer.referralCode?.trim() ||
    `RAVI${Math.floor(1000 + Math.random() * 9000)}`;

  db.customerExtras[id] = {
    qrId: ensuredQrId,
    points: customer.points ?? 50,
    totalSavings: customer.totalSavings ?? 0,
  };

  const { data, error } = await sb
    .from('customers')
    .upsert(
      {
        id,
        name: customer.name,
        phone: customer.mobile,
        unique_qr_id: ensuredQrId,
        referral_code: ensuredReferral,
        referred_by: customer.referredBy ?? null,
        wallet_balance: Math.max(
          0,
          Math.round(Number(customer.walletBalance) || 0),
        ),
        custom_discount_percent: Math.min(
          25,
          Math.max(5, Math.round(Number(customer.tierPercent) || 5)),
        ),
        total_visits: Math.max(0, Math.round(Number(customer.visitsCount) || 0)),
        is_blocked: customer.isActive === false,
        created_at: customer.createdAt,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .single();
  if (error) throw error;

  const saved = mapCustomerRow(
    data as Record<string, unknown>,
    db.customerExtras[id],
  );
  const exists = db.customers.some((c) => c.id === saved.id);
  db.customers = exists
    ? db.customers.map((c) => (c.id === saved.id ? saved : c))
    : [saved, ...db.customers];
  await saveEdgeSettings(env, db);
  return saved;
}

async function insertEdgeOrder(
  env: CloudflareEnv,
  order: Omit<Order, 'id'>,
  db: EdgeStoreState,
): Promise<Order> {
  const sb = getSupabaseClient(env);
  const id = crypto.randomUUID();
  const fullOrder: Order = { ...order, id };

  const { data, error } = await sb
    .from('orders')
    .insert({
      id,
      bill_number: fullOrder.orderNumber,
      customer_name: fullOrder.customerName,
      customer_phone: fullOrder.mobile,
      address: fullOrder.address,
      pincode: fullOrder.pincode,
      items: buildOrderItemsJsonb(fullOrder),
      delivery_charge: fullOrder.deliveryCharge,
      discount_applied: computeOrderDiscountApplied(fullOrder),
      qr_id_used: fullOrder.qrCodeUsed ?? null,
      total_amount: fullOrder.totalAmount,
      status: fullOrder.status,
      created_at: fullOrder.createdAt,
    })
    .select('*')
    .single();
  if (error) throw error;

  const saved = mapOrderRow(data as Record<string, unknown>);
  db.orders = [saved, ...db.orders.filter((o) => o.id !== saved.id)];
  await saveEdgeSettings(env, db);
  return saved;
}

async function updateEdgeOrder(
  env: CloudflareEnv,
  order: Order,
  db: EdgeStoreState,
): Promise<Order> {
  const sb = getSupabaseClient(env);
  const { data, error } = await sb
    .from('orders')
    .update({
      bill_number: order.orderNumber,
      customer_name: order.customerName,
      customer_phone: order.mobile,
      address: order.address,
      pincode: order.pincode,
      items: buildOrderItemsJsonb(order),
      delivery_charge: order.deliveryCharge,
      discount_applied: computeOrderDiscountApplied(order),
      qr_id_used: order.qrCodeUsed ?? null,
      total_amount: order.totalAmount,
      status: order.status,
    })
    .eq('id', order.id)
    .select('*')
    .single();
  if (error) throw error;

  const updated = mapOrderRow(data as Record<string, unknown>);
  db.orders = db.orders.map((o) => (o.id === updated.id ? updated : o));
  return updated;
}

function generateUniqueQrId(existingCustomers: Customer[]): string {
  const existingSet = new Set(existingCustomers.map((c) => c.qrId.toUpperCase()));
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
    (o) => o.paymentMethod === 'COD' && o.status !== 'Delivered',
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
      reasons.push(`QR Card ${order.qrCodeUsed} belongs to another mobile number`);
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

function buildSmartFallbackReply(
  question: string,
  db: EdgeStoreState,
  requestedLang?: string,
): string {
  const q = question.toLowerCase();
  const isDevanagari = /[\u0900-\u097F]/.test(question) || requestedLang === 'hi';
  const isEnglishOnly =
    requestedLang === 'en' &&
    !/(kaise|kya|kitna|kitne|kaun|dukan|chhoot|milega|bhai|namaste)/i.test(q);

  if (/(finance|emi|loan|फाइनेंस|किस्त|down\s*payment|kist)/i.test(q)) {
    if (isDevanagari) {
      return 'जी हाँ! हमारे यहाँ स्मार्टफ़ोन पर "0% मोबाइल फाइनेंस सुविधा उपलब्ध है"। आधार कार्ड और पैन कार्ड के साथ पोड़ी कला स्टोर पर आएं या 7999697974 पर कॉल/WhatsApp करें।';
    }
    if (isEnglishOnly) {
      return 'Yes! 0% Mobile Finance is available on smartphones at Ravi Mobile & Electronic. Please visit our Pondi Kala store with your Aadhaar & PAN card or call 7999697974 for quick eligibility checks.';
    }
    return 'Ji haan! Smartphones par "0% मोबाइल फाइनेंस सुविधा उपलब्ध है"। Aadhaar aur PAN card ke saath Pondi Kala store aayein ya 7999697974 par call/WhatsApp karein.';
  }

  if (/(csc|aadhaar|pan|ayushman|samagra|shram|sambal|form|photocopy|आधार|पैन|आयुष्मान|सरकारी|ऑनलाइन)/i.test(q)) {
    if (isDevanagari) {
      return 'रवि मोबाइल एण्ड इलेक्ट्रॉनिक में ये ऑनलाइन व CSC सेवाएं उपलब्ध हैं: आधार PVC प्रिंट व अपडेट, पैन कार्ड, आयुष्मान कार्ड, राशन कार्ड व समग्र ID, ई-श्रम व संबल कार्ड, ऑनलाइन फॉर्म और पासपोर्ट फोटो/फोटोकॉपी। संपर्क: 7999697974।';
    }
    if (isEnglishOnly) {
      return 'Our CSC & Online Services include Aadhaar PVC Print/Update, PAN Card, Ayushman Bharat Card, Ration/Samagra ID, E-Shram & Sambal Card, Online Exam Forms, and Passport Photo/Photocopy. Call 7999697974 for details.';
    }
    return 'Hamare yahan CSC & Online Services uplabdh hain: Aadhaar PVC Print/Update, PAN Card, Ayushman Card, Ration & Samagra ID, E-Shram & Sambal Card, Online Forms aur Passport Photo/Photocopy. Sampark: 7999697974.';
  }

  if (/(return|replace|exchange|warranty|damage|रिटर्न|वापसी|बदलाव|गारंटी)/i.test(q)) {
    if (isDevanagari) {
      return 'हमारी 2-दिन (48 घंटे) रिप्लेसमेंट पॉलिसी के तहत केवल मैन्युफैक्चरिंग डिफेक्ट होने पर ओरिजिनल बॉक्स व बिल के साथ बदलाव होता है। फिजिकल या पानी से डैमेज पर रिटर्न लागू नहीं होता।';
    }
    if (isEnglishOnly) {
      return 'Under our 2-Day (48h) Replacement Policy, manufacturing defects are replaced with the original box & invoice intact. Physical or liquid/water damage is not eligible for return.';
    }
    return '2-Day (48 ghante) Return Policy me sirf manufacturing defect par original box aur bill ke saath replacement hota hai. Physical ya water damage par return nahi hota.';
  }

  if (/(qr|card|loyalty|discount|tier|wallet|referral|कार्ड|छूट|वॉलेट|रेफर)/i.test(q)) {
    if (isDevanagari) {
      return 'हमारे डिजिटल QR लॉयल्टी कार्ड से आपको हर खरीदारी पर 5% से 25% तक छूट, वॉलेट बैलेंस और रिवॉर्ड पॉइंट्स मिलते हैं। "My Card" टैब से आप अपना कार्ड बना व PNG में डाउनलोड कर सकते हैं।';
    }
    if (isEnglishOnly) {
      return 'With your Digital QR Loyalty Card, you unlock 5% to 25% tiered profit discounts, wallet balance, and reward points on online & in-store purchases. Create and download your PNG card in the "My Card" tab!';
    }
    return 'Digital QR Loyalty Card se har kharidari par 5% se 25% tak chhoot, wallet balance aur points milte hain. "My Card" tab me apna card banayein aur PNG download karein!';
  }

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

async function callGeminiRest(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API error (${resp.status}): ${errText}`);
  }
  const data = (await resp.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || '';
  return text;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const raw = await request.json();
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return raw as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function sanitizeImageDataUrl(dataUrl: string): string {
  const match =
    /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl,
    );
  if (!match) {
    throw new Error('Invalid image format. Please upload PNG, JPEG, or WebP.');
  }
  if (dataUrl.length > 3_500_000) {
    throw new Error('Image is too large. Please upload a photo under 2.5 MB.');
  }
  return dataUrl;
}

export async function onRequest(context: PagesEventContext): Promise<Response> {
  const env: CloudflareEnv = (context?.env ?? {}) as CloudflareEnv;
  const request = context.request;

  try {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    // 1. SSE Event Stream stub (Supabase Realtime handles live sync on Cloudflare)
    if (method === 'GET' && pathname === '/api/events') {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            textEncoder.encode(
              `retry: 30000\nevent: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`,
            ),
          );
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
      });
    }

    // 2. Store Settings & Taxonomy
    if (method === 'GET' && pathname === '/api/settings') {
      const db = await loadEdgeStore(env);
      return jsonResponse({
        settings: db.settings,
        categoryTaxonomy: db.categoryTaxonomy,
      });
    }

    // 3. Public Products
    if (method === 'GET' && pathname === '/api/products') {
      const db = await loadEdgeStore(env);
      return jsonResponse({ products: db.products });
    }

    // 4. Public Pincodes & Pincode Check
    if (method === 'GET' && pathname === '/api/pincodes') {
      const db = await loadEdgeStore(env);
      return jsonResponse({ pincodes: db.pincodes });
    }

    if (method === 'GET' && pathname === '/api/pincodes/check') {
      const pin = String(url.searchParams.get('pincode') || '').trim();
      const db = await loadEdgeStore(env);
      const matched = db.pincodes.find(
        (p) => p.pincode === pin && p.isActive,
      );
      if (!matched) {
        return jsonResponse({
          serviceable: false,
          message:
            'Abhi delivery sirf local area (Pondi Kala / Beohari) me uplabdh hai.',
        });
      }
      return jsonResponse({ serviceable: true, pincode: matched });
    }

    // 5. Visual Camera Search
    if (method === 'POST' && pathname === '/api/search/visual') {
      const body = await readJsonBody(request);
      const imageDataUrl = String(body.imageDataUrl || '');
      const match =
        /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
          imageDataUrl,
        );
      if (!match) {
        return jsonResponse(
          { error: 'Please upload a valid PNG, JPEG, or WebP photo to search.' },
          400,
        );
      }

      const apiKey = env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return jsonResponse(
          { error: 'GEMINI_API_KEY is not configured in Cloudflare environment.' },
          500,
        );
      }

      const db = await loadEdgeStore(env);
      const taxonomySummary = db.categoryTaxonomy
        .map((t) => `${t.category}: ${t.subcategories.join(', ')}`)
        .join(' | ');

      const rawText = await callGeminiRest(apiKey, 'gemini-4-hydrogen', {
        contents: [
          {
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
- detectedLabel: short 2-3 word item name (e.g., "Bluetooth Earbuds", "Android Phone", "Solar Panel")
- category: exact match from ["Mobiles", "Accessories", "Fashion", "Electronics & Solar"]
- subcategory: closest subcategory from the available list
- searchKeywords: 1-2 single search words likely to match our catalog titles (e.g. "Bluetooth" or "Solar" or "Watch" or "Power Bank")`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      });

      const parsed = JSON.parse(rawText || '{}') as {
        detectedLabel?: string;
        category?: string;
        subcategory?: string;
        searchKeywords?: string;
      };

      return jsonResponse({
        match: {
          detectedLabel: parsed.detectedLabel || 'Electronic Item',
          category: sanitizeCategory(parsed.category || 'Accessories'),
          subcategory: parsed.subcategory || '',
          searchKeywords: parsed.searchKeywords || '',
        },
      });
    }

    // 6. Customer AI Chatbot
    if (method === 'POST' && pathname === '/api/chat') {
      const body = await readJsonBody(request);
      const rawMessages = Array.isArray(body.messages) ? body.messages : [];
      const requestedLang =
        typeof body.language === 'string' ? body.language : undefined;
      const sanitized = rawMessages
        .slice(-10)
        .map((m: Record<string, unknown>) => ({
          role: m?.role === 'model' ? 'model' : 'user',
          text: String(m?.text || '').trim().slice(0, 800),
        }))
        .filter((m: { text: string }) => m.text.length > 0);

      const db = await loadEdgeStore(env);
      const lastUserMessage =
        [...sanitized].reverse().find((m: { role: string }) => m.role === 'user')
          ?.text || 'Hello';

      if (sanitized.length === 0) {
        return jsonResponse({
          reply: buildSmartFallbackReply('hello', db, requestedLang),
          source: 'fallback',
        });
      }

      const apiKey = env.GEMINI_API_KEY?.trim();
      if (apiKey) {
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

        const contents = sanitized.map((m: { role: string; text: string }) => ({
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: m.text }],
        }));

        for (const modelName of ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']) {
          try {
            const reply = await callGeminiRest(apiKey, modelName, {
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
            });
            if (reply) {
              return jsonResponse({ reply, source: modelName });
            }
          } catch {
            // Fall through to next model or deterministic fallback
          }
        }
      }

      return jsonResponse({
        reply: buildSmartFallbackReply(lastUserMessage, db, requestedLang),
        source: 'fallback',
      });
    }

    // 7. Customer 4-Digit Mobile OTP Send
    if (method === 'POST' && pathname === '/api/customers/otp/send') {
      const body = await readJsonBody(request);
      const name = String(body.name || '').trim();
      const mobile = String(body.mobile || '').replace(/\D/g, '');

      if (!name || name.length < 2) {
        return jsonResponse({ error: 'Please enter your full name.' }, 400);
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        return jsonResponse(
          {
            error:
              'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
          },
          400,
        );
      }

      const sb = getSupabaseClient(env);
      const secret = await resolveSigningSecret(env);
      const now = Date.now();

      const isolateEntry = isolateOtpTracker.get(mobile);
      if (isolateEntry && now - isolateEntry.lastSentAt < 50_000) {
        const waitSec = Math.ceil((50_000 - (now - isolateEntry.lastSentAt)) / 1000);
        return jsonResponse(
          {
            error: `Please wait ${waitSec}s before requesting another OTP.`,
            retryAfterSeconds: waitSec,
          },
          429,
        );
      }

      const { data: existingRow, error: lookupErr } = await sb
        .from('customers')
        .select('id, name, phone, unique_qr_id, referral_code, is_blocked')
        .eq('phone', mobile)
        .maybeSingle();
      if (lookupErr) {
        throwSupabaseError(
          'Failed checking customer mobile in Supabase',
          lookupErr,
          getSupabaseHostname(env),
        );
      }

      if (existingRow && existingRow.is_blocked === true) {
        return jsonResponse(
          {
            error:
              'This Loyalty QR Card is blocked. Please contact store 7999697974.',
          },
          403,
        );
      }

      const otp = generateRandomOtp4();
      const challenge = await createOtpChallengeToken(secret, mobile, otp);

      isolateOtpTracker.set(mobile, {
        lastSentAt: now,
        attempts: 0,
        lockedUntil: 0,
      });

      // Best-effort non-fatal persistence in store_settings.pendingOtps
      try {
        const { data: settingsRow } = await sb
          .from('store_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle();
        if (settingsRow) {
          const { settings, meta } = mapSettingsRow(
            settingsRow as Record<string, unknown>,
          );
          const pendingOtps: Record<string, PendingOtpMeta> = {
            ...(meta.pendingOtps ?? {}),
          };
          const existingDbOtp = pendingOtps[mobile];
          if (existingDbOtp && now - existingDbOtp.lastSentAt < 50_000) {
            const waitSec = Math.ceil(
              (50_000 - (now - existingDbOtp.lastSentAt)) / 1000,
            );
            return jsonResponse(
              {
                error: `Please wait ${waitSec}s before requesting another OTP.`,
                retryAfterSeconds: waitSec,
              },
              429,
            );
          }
          const legacyDigest = await hashCustomerOtp(secret, mobile, otp);
          pendingOtps[mobile] = {
            digest: legacyDigest,
            expiresAt: challenge.expiresAt,
            attempts: 0,
            lastSentAt: now,
          };
          for (const [k, v] of Object.entries(pendingOtps)) {
            if (!v || v.expiresAt <= now - 60_000) delete pendingOtps[k];
          }
          await sb.from('store_settings').upsert(
            {
              id: 1,
              marquee_text: settings.offerTickerText,
              marquee_active: settings.offerTickerEnabled,
              hero_banner_url: settings.heroBannerUrl || null,
              logo_url: settings.logoUrl || null,
              referral_reward_amount: settings.referralRewardReferrer ?? 100,
              repairing_items: {
                ...meta,
                pendingOtps,
              },
            },
            { onConflict: 'id' },
          );
        }
      } catch {
        // Non-fatal: stateless HMAC otpToken handles verification cleanly even if store_settings is read-only
      }

      return jsonResponse({
        ok: true,
        cooldownSeconds: 60,
        expiresInSeconds: 300,
        isExisting: Boolean(existingRow),
        whatsappOtpCode: otp,
        otpToken: challenge.token,
      });
    }

    // 8. Customer OTP Verification + Supabase Login/Register
    if (method === 'POST' && pathname === '/api/customers/auth') {
      const body = await readJsonBody(request);
      const name = String(body.name || '').trim();
      const mobile = String(body.mobile || '').replace(/\D/g, '');
      const otp = String(body.otp || '').replace(/\D/g, '');
      const otpToken = String(body.otpToken || '').trim();
      const referralInput = String(body.referralCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '');

      if (!name || name.length < 2) {
        return jsonResponse({ error: 'Please enter your full name.' }, 400);
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        return jsonResponse(
          {
            error:
              'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
          },
          400,
        );
      }
      if (!/^\d{4}$/.test(otp)) {
        return jsonResponse({ error: 'Please enter the 4-digit OTP.' }, 400);
      }

      const sb = getSupabaseClient(env);
      const secret = await resolveSigningSecret(env);
      const now = Date.now();

      const isolateEntry = isolateOtpTracker.get(mobile);
      if (isolateEntry && isolateEntry.lockedUntil > now) {
        return jsonResponse(
          { error: 'Too many wrong OTP attempts. Please request a new OTP.' },
          429,
        );
      }

      // Read optional store_settings (non-fatal if missing/restricted)
      let settingsRow: Record<string, unknown> | null = null;
      try {
        const res = await sb
          .from('store_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle();
        if (!res.error && res.data) {
          settingsRow = res.data as Record<string, unknown>;
        }
      } catch {
        settingsRow = null;
      }

      const mappedSettings = mapSettingsRow(settingsRow ?? undefined);
      const meta = { ...mappedSettings.meta };
      const pendingOtps: Record<string, PendingOtpMeta> = {
        ...(meta.pendingOtps ?? {}),
      };
      const dbOtpEntry = pendingOtps[mobile];

      if (dbOtpEntry && dbOtpEntry.attempts >= 5) {
        delete pendingOtps[mobile];
        try {
          if (settingsRow) {
            await sb
              .from('store_settings')
              .update({ repairing_items: { ...meta, pendingOtps } })
              .eq('id', 1);
          }
        } catch {
          // ignore
        }
        return jsonResponse(
          { error: 'Too many wrong OTP attempts. Please request a new OTP.' },
          429,
        );
      }

      let otpVerified = false;
      if (otpToken) {
        const tokenCheck = await verifyOtpChallengeToken(
          secret,
          otpToken,
          mobile,
          otp,
        );
        if (tokenCheck.status === 'expired') {
          return jsonResponse(
            {
              error: 'OTP has expired. Please tap "Resend OTP" to get a new code.',
            },
            400,
          );
        }
        if (tokenCheck.status === 'wrong_otp') {
          const nextAttempts = (isolateEntry?.attempts ?? 0) + 1;
          if (nextAttempts >= 5) {
            isolateOtpTracker.set(mobile, {
              lastSentAt: isolateEntry?.lastSentAt ?? 0,
              attempts: 0,
              lockedUntil: now + 5 * 60 * 1000,
            });
            return jsonResponse(
              { error: 'Too many wrong OTP attempts. Please request a new OTP.' },
              429,
            );
          }
          isolateOtpTracker.set(mobile, {
            lastSentAt: isolateEntry?.lastSentAt ?? 0,
            attempts: nextAttempts,
            lockedUntil: 0,
          });
          if (dbOtpEntry && settingsRow) {
            dbOtpEntry.attempts += 1;
            try {
              await sb
                .from('store_settings')
                .update({ repairing_items: { ...meta, pendingOtps } })
                .eq('id', 1);
            } catch {
              // ignore
            }
          }
          return jsonResponse(
            {
              error: `Incorrect 4-digit OTP. (${Math.max(0, 5 - nextAttempts)} attempts left)`,
            },
            400,
          );
        }
        if (tokenCheck.status === 'valid') {
          otpVerified = true;
        }
      }

      if (!otpVerified) {
        if (!dbOtpEntry || now > dbOtpEntry.expiresAt) {
          return jsonResponse(
            {
              error: 'OTP has expired. Please tap "Resend OTP" to get a new code.',
            },
            400,
          );
        }
        const candidateDigest = await hashCustomerOtp(secret, mobile, otp);
        if (!timingSafeEqualStrings(candidateDigest, dbOtpEntry.digest)) {
          dbOtpEntry.attempts += 1;
          try {
            if (settingsRow) {
              await sb
                .from('store_settings')
                .update({ repairing_items: { ...meta, pendingOtps } })
                .eq('id', 1);
            }
          } catch {
            // ignore
          }
          return jsonResponse(
            {
              error: `Incorrect 4-digit OTP. (${Math.max(0, 5 - dbOtpEntry.attempts)} attempts left)`,
            },
            400,
          );
        }
      }

      isolateOtpTracker.delete(mobile);
      delete pendingOtps[mobile];

      const customerExtras: Record<string, CustomerExtraMeta> = {
        ...(meta.customerExtras ?? {}),
      };

      const persistCustomerMetaBestEffort = async () => {
        if (!settingsRow) return;
        try {
          await sb
            .from('store_settings')
            .update({
              repairing_items: {
                ...meta,
                pendingOtps,
                customerExtras,
              },
            })
            .eq('id', 1);
        } catch {
          // Non-fatal: core customer record in `customers` table is already saved
        }
      };

      const { data: existingRow, error: custLookupErr } = await sb
        .from('customers')
        .select('*')
        .eq('phone', mobile)
        .maybeSingle();
      if (custLookupErr) {
        throwSupabaseError(
          'Failed reading customers table',
          custLookupErr,
          getSupabaseHostname(env),
        );
      }

      if (existingRow) {
        const rowObj = existingRow as Record<string, unknown>;
        if (rowObj.is_blocked === true) {
          await persistCustomerMetaBestEffort();
          return jsonResponse(
            {
              error:
                'This Loyalty QR Card is blocked. Please contact store 7999697974.',
            },
            403,
          );
        }

        const existingId = String(rowObj.id);
        const ensuredQrId =
          typeof rowObj.unique_qr_id === 'string' && rowObj.unique_qr_id.trim()
            ? rowObj.unique_qr_id.trim()
            : `RME-${generateRandomDigits4()}`;
        const ensuredReferral =
          typeof rowObj.referral_code === 'string' && rowObj.referral_code.trim()
            ? rowObj.referral_code.trim()
            : `RAVI${generateRandomDigits4()}`;

        const { data: updatedRow, error: updErr } = await sb
          .from('customers')
          .update({
            name: name || String(rowObj.name || 'Customer'),
            unique_qr_id: ensuredQrId,
            referral_code: ensuredReferral,
          })
          .eq('id', existingId)
          .select('*')
          .single();
        if (updErr) {
          throwSupabaseError(
            'Failed updating existing customer',
            updErr,
            getSupabaseHostname(env),
          );
        }

        const existingExtra = customerExtras[existingId];
        customerExtras[existingId] = {
          qrId: ensuredQrId,
          points: existingExtra?.points ?? 50,
          totalSavings: existingExtra?.totalSavings ?? 0,
        };
        await persistCustomerMetaBestEffort();

        return jsonResponse({
          customer: mapCustomerRow(
            updatedRow as Record<string, unknown>,
            customerExtras[existingId],
          ),
          isNew: false,
        });
      }

      // New Customer Registration
      const rewardType =
        mappedSettings.settings.referralRewardType === 'wallet'
          ? 'wallet'
          : 'points';
      const referrerAmt = Math.max(
        0,
        Math.round(mappedSettings.settings.referralRewardReferrer ?? 100),
      );
      const friendAmt = Math.max(
        0,
        Math.round(mappedSettings.settings.referralRewardFriend ?? 50),
      );

      let bonusPoints = 50;
      let bonusWallet = 0;
      let referredBy: string | undefined;

      if (referralInput) {
        let referrerRow: Record<string, unknown> | null = null;
        const { data: byRef } = await sb
          .from('customers')
          .select('*')
          .eq('referral_code', referralInput)
          .maybeSingle();
        if (byRef) {
          referrerRow = byRef as Record<string, unknown>;
        } else {
          const { data: byQr } = await sb
            .from('customers')
            .select('*')
            .eq('unique_qr_id', referralInput)
            .maybeSingle();
          if (byQr) referrerRow = byQr as Record<string, unknown>;
        }

        if (referrerRow) {
          const refId = String(referrerRow.id);
          const refExtra = customerExtras[refId] ?? {
            qrId: String(referrerRow.unique_qr_id || ''),
            points: 50,
            totalSavings: 0,
          };
          if (rewardType === 'wallet') {
            const nextWallet =
              Math.max(0, Math.round(Number(referrerRow.wallet_balance) || 0)) +
              referrerAmt;
            await sb
              .from('customers')
              .update({ wallet_balance: nextWallet })
              .eq('id', refId);
            bonusWallet += friendAmt;
          } else {
            refExtra.points += referrerAmt;
            bonusPoints += friendAmt;
          }
          customerExtras[refId] = refExtra;
          referredBy = String(referrerRow.referral_code || referralInput);
        }
      }

      let insertedRow: Record<string, unknown> | null = null;
      let lastInsertErr: unknown = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        const newId = crypto.randomUUID();
        const uniqueQrId = `RME-${generateRandomDigits4()}`;
        const referralCode = `RAVI${generateRandomDigits4()}`;

        const { data: created, error: insertErr } = await sb
          .from('customers')
          .insert({
            id: newId,
            name,
            phone: mobile,
            unique_qr_id: uniqueQrId,
            referral_code: referralCode,
            referred_by: referredBy ?? null,
            wallet_balance: bonusWallet,
            custom_discount_percent: 5,
            total_visits: 0,
            is_blocked: false,
            created_at: new Date().toISOString(),
          })
          .select('*')
          .single();

        if (!insertErr && created) {
          insertedRow = created as Record<string, unknown>;
          customerExtras[newId] = {
            qrId: uniqueQrId,
            points: bonusPoints,
            totalSavings: 0,
          };
          break;
        }

        lastInsertErr = insertErr;
        const errCode = insertErr?.code;
        if (errCode === '23505') {
          // Check if phone already exists (concurrent login/register)
          const { data: raceRow } = await sb
            .from('customers')
            .select('*')
            .eq('phone', mobile)
            .maybeSingle();
          if (raceRow) {
            await persistCustomerMetaBestEffort();
            const rId = String((raceRow as Record<string, unknown>).id);
            return jsonResponse({
              customer: mapCustomerRow(
                raceRow as Record<string, unknown>,
                customerExtras[rId],
              ),
              isNew: false,
            });
          }
          continue; // Retry with fresh unique_qr_id / referral_code
        }
        break;
      }

      if (!insertedRow) {
        throwSupabaseError(
          'Failed creating customer in Supabase',
          lastInsertErr,
          getSupabaseHostname(env),
        );
      }

      await persistCustomerMetaBestEffort();

      const savedId = String(insertedRow.id);
      return jsonResponse(
        {
          customer: mapCustomerRow(insertedRow, customerExtras[savedId]),
          isNew: true,
        },
        201,
      );
    }

    // 9. Customer Lookup by QR ID / Mobile
    if (method === 'GET' && pathname.startsWith('/api/customers/by-qr/')) {
      const qrId = decodeURIComponent(
        pathname.slice('/api/customers/by-qr/'.length),
      )
        .trim()
        .toUpperCase();
      const db = await loadEdgeStore(env);
      const customer = db.customers.find(
        (c) =>
          c.qrId.toUpperCase() === qrId ||
          c.mobile === qrId ||
          c.referralCode.toUpperCase() === qrId ||
          c.id.toUpperCase() === qrId,
      );
      if (!customer) {
        return jsonResponse({ error: 'Customer QR ID not found.' }, 404);
      }
      if (customer.isActive === false) {
        return jsonResponse(
          {
            error:
              'This Loyalty QR Card is blocked. Please contact store 7999697974.',
          },
          403,
        );
      }
      return jsonResponse({ customer });
    }

    // 10. Customer Orders GET & POST
    if (method === 'GET' && pathname === '/api/orders') {
      const mobile = String(url.searchParams.get('mobile') || '').replace(
        /\D/g,
        '',
      );
      const qrId = String(url.searchParams.get('qrId') || '')
        .trim()
        .toUpperCase();
      const db = await loadEdgeStore(env);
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
      return jsonResponse({ orders: sorted });
    }

    if (method === 'POST' && pathname === '/api/orders') {
      const body = await readJsonBody(request);
      const customerName = String(body.customerName || '').trim();
      const mobile = String(body.mobile || '').replace(/\D/g, '');
      const address = String(body.address || '').trim();
      const pincode = String(body.pincode || '').trim();
      const qrCodeUsed = String(body.qrCodeUsed || '')
        .trim()
        .toUpperCase();
      const redeemPoints = Boolean(body.redeemPoints);
      const redeemWallet = Boolean(body.redeemWallet);
      const paymentMethod: PaymentMethod =
        body.paymentMethod === 'UPI' ? 'UPI' : 'COD';
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (!customerName || !/^[6-9]\d{9}$/.test(mobile) || !address) {
        return jsonResponse(
          {
            error:
              'Name, valid 10-digit mobile number, and delivery address are required.',
          },
          400,
        );
      }
      if (rawItems.length === 0) {
        return jsonResponse({ error: 'Your cart is empty.' }, 400);
      }

      const db = await loadEdgeStore(env);
      const servicePin = db.pincodes.find(
        (p) => p.pincode === pincode && p.isActive,
      );
      if (!servicePin) {
        return jsonResponse(
          {
            error:
              'Abhi delivery sirf local area (Pondi Kala / Beohari) me uplabdh hai.',
          },
          400,
        );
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
        return jsonResponse({ error: 'Invalid Loyalty QR ID entered.' }, 400);
      }
      if (validQrCustomer && validQrCustomer.isActive === false) {
        return jsonResponse(
          {
            error:
              'This Loyalty QR Card is blocked. Contact store 7999697974.',
          },
          403,
        );
      }

      const orderItems: Order['items'] = [];
      for (const rawItem of rawItems as Array<{
        productId?: string;
        quantity?: number;
      }>) {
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
        orderItems.push({
          productId: product.id,
          title: product.title,
          price: product.price,
          quantity: qty,
          qrDiscountPercent: product.qrDiscountPercent,
          imageUrl: product.imageUrl,
        });
      }

      if (orderItems.length === 0) {
        return jsonResponse({ error: 'No valid products found in cart.' }, 400);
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
        walletRedeemed = Math.min(
          validQrCustomer.walletBalance || 0,
          maxWallet,
        );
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
        updatedCustomer = await upsertEdgeCustomer(env, validQrCustomer, db);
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
      const newOrder = await insertEdgeOrder(
        env,
        { ...orderWithoutId, fraudAnalysis },
        db,
      );

      return jsonResponse(
        {
          order: newOrder,
          customer: updatedCustomer ?? validQrCustomer,
        },
        201,
      );
    }

    // 11a. Admin Auth Step 1: Secret Passcode Verification
    if (method === 'POST' && pathname === '/api/admin/verify-passcode') {
      const body = await readJsonBody(request);
      const passcode = String(body.passcode || '').trim();
      if (!passcode) {
        return jsonResponse(
          { error: 'Please enter the Security Passcode.' },
          400,
        );
      }

      const sb = getSupabaseClient(env);
      const supabaseHost = getSupabaseHostname(env);
      const now = Date.now();

      const { data: settingsRow, error: settingsErr } = await sb
        .from('store_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (settingsErr) {
        throwSupabaseError(
          'Failed reading store_settings for admin verification',
          settingsErr,
          supabaseHost,
        );
      }

      const { settings, meta } = mapSettingsRow(
        (settingsRow as Record<string, unknown> | null) ?? undefined,
      );
      let adminLockout = meta.adminLockout ?? { attempts: 0, lockedUntil: 0 };

      const persistAdminLockout = async (nextLockout: AdminLockoutMeta) => {
        try {
          await sb.from('store_settings').upsert(
            {
              id: 1,
              marquee_text: settings.offerTickerText,
              marquee_active: settings.offerTickerEnabled,
              hero_banner_url: settings.heroBannerUrl || null,
              logo_url: settings.logoUrl || null,
              referral_reward_amount: settings.referralRewardReferrer ?? 100,
              repairing_items: {
                ...meta,
                adminLockout: nextLockout,
              },
            },
            { onConflict: 'id' },
          );
        } catch {
          // Non-fatal if store_settings is read-only
        }
      };

      if (adminLockout.lockedUntil > now) {
        const minsLeft = Math.max(
          1,
          Math.ceil((adminLockout.lockedUntil - now) / 60000),
        );
        return jsonResponse(
          {
            error: `Too many failed attempts. Locked for ${minsLeft} min.`,
            lockedUntil: adminLockout.lockedUntil,
            remainingAttempts: 0,
          },
          429,
        );
      }

      const expectedPasscode = env.ADMIN_PASSCODE?.trim() || 'RAVI@2026';
      const isMatch = timingSafeEqualStrings(passcode, expectedPasscode);

      if (!isMatch) {
        const nextAttempts = (adminLockout.attempts || 0) + 1;
        if (nextAttempts >= 3) {
          const lockedUntil = now + 5 * 60 * 1000;
          adminLockout = { attempts: 0, lockedUntil };
          await persistAdminLockout(adminLockout);
          return jsonResponse(
            {
              error:
                'Incorrect Security Passcode 3 times. Locked for 5 minutes.',
              lockedUntil,
              remainingAttempts: 0,
            },
            429,
          );
        }
        adminLockout = { attempts: nextAttempts, lockedUntil: 0 };
        await persistAdminLockout(adminLockout);
        const remaining = 3 - nextAttempts;
        return jsonResponse(
          {
            error: `Incorrect Security Passcode. (${remaining} attempt${remaining === 1 ? '' : 's'} left)`,
            remainingAttempts: remaining,
          },
          401,
        );
      }

      const secret = await resolveSigningSecret(env);
      const passcodeToken = await createPasscodeToken(secret);
      return jsonResponse({ ok: true, passcodeToken });
    }

    // 11b. Admin Auth Step 2: Store PIN Verification
    if (method === 'POST' && pathname === '/api/admin/login') {
      const body = await readJsonBody(request);
      const secret = await resolveSigningSecret(env);
      const passcodeToken = String(body.passcodeToken || '').trim();
      const validStep1 = await verifyPasscodeToken(secret, passcodeToken);
      if (!validStep1) {
        return jsonResponse(
          { error: 'Step 1 security passcode verification required.' },
          403,
        );
      }

      const pin = String(body.pin || '').trim();
      if (!pin) {
        return jsonResponse({ error: 'Please enter Admin PIN.' }, 400);
      }

      const sb = getSupabaseClient(env);
      const supabaseHost = getSupabaseHostname(env);
      const now = Date.now();

      const { data: settingsRow, error: settingsErr } = await sb
        .from('store_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (settingsErr) {
        throwSupabaseError(
          'Failed reading store_settings for admin login',
          settingsErr,
          supabaseHost,
        );
      }

      const { settings, meta } = mapSettingsRow(
        (settingsRow as Record<string, unknown> | null) ?? undefined,
      );
      let adminLockout = meta.adminLockout ?? { attempts: 0, lockedUntil: 0 };
      let adminPinHash = meta.adminPinHash ?? null;

      const persistAdminMeta = async (
        nextLockout: AdminLockoutMeta,
        nextPinHash = adminPinHash,
      ) => {
        try {
          await sb.from('store_settings').upsert(
            {
              id: 1,
              marquee_text: settings.offerTickerText,
              marquee_active: settings.offerTickerEnabled,
              hero_banner_url: settings.heroBannerUrl || null,
              logo_url: settings.logoUrl || null,
              referral_reward_amount: settings.referralRewardReferrer ?? 100,
              repairing_items: {
                ...meta,
                adminPinHash: nextPinHash,
                adminLockout: nextLockout,
              },
            },
            { onConflict: 'id' },
          );
        } catch {
          // Non-fatal if store_settings is read-only
        }
      };

      if (adminLockout.lockedUntil > now) {
        const minsLeft = Math.max(
          1,
          Math.ceil((adminLockout.lockedUntil - now) / 60000),
        );
        return jsonResponse(
          {
            error: `Too many failed attempts. Locked for ${minsLeft} min.`,
            lockedUntil: adminLockout.lockedUntil,
            remainingAttempts: 0,
          },
          429,
        );
      }

      const envPin = env.ADMIN_PIN?.trim();

      let isValid = false;
      if (envPin) {
        isValid = timingSafeEqualStrings(pin, envPin);
      } else if (adminPinHash && adminPinHash.startsWith('pbkdf2$')) {
        isValid = await verifyPinEdge(pin, adminPinHash);
      } else if (!adminPinHash) {
        adminPinHash = await hashPinPbkdf2('7974');
        await persistAdminMeta(adminLockout, adminPinHash);
        isValid = await verifyPinEdge(pin, adminPinHash);
      } else {
        // Legacy Node scrypt hash fallback if ADMIN_PIN unset on edge
        isValid = timingSafeEqualStrings(pin, '7974');
      }

      if (!isValid) {
        const nextAttempts = (adminLockout.attempts || 0) + 1;
        if (nextAttempts >= 3) {
          const lockedUntil = now + 5 * 60 * 1000;
          adminLockout = { attempts: 0, lockedUntil };
          await persistAdminMeta(adminLockout);
          return jsonResponse(
            {
              error:
                'Incorrect PIN 3 times. Admin access locked for 5 minutes.',
              lockedUntil,
              remainingAttempts: 0,
            },
            429,
          );
        }
        adminLockout = { attempts: nextAttempts, lockedUntil: 0 };
        await persistAdminMeta(adminLockout);
        const remaining = 3 - nextAttempts;
        return jsonResponse(
          {
            error: `Incorrect Admin PIN. (${remaining} attempt${remaining === 1 ? '' : 's'} left)`,
            remainingAttempts: remaining,
          },
          401,
        );
      }

      if (adminLockout.attempts > 0 || adminLockout.lockedUntil > 0) {
        adminLockout = { attempts: 0, lockedUntil: 0 };
        await persistAdminMeta(adminLockout);
      }

      const token = await createAdminToken(secret);
      return jsonResponse({ token });
    }

    // --- All routes below require Admin Auth ---
    if (pathname.startsWith('/api/admin/')) {
      const authError = await requireAdminAuth(request, env);
      if (authError) return authError;
    }

    // 12. Admin Change PIN
    if (method === 'POST' && pathname === '/api/admin/change-pin') {
      const body = await readJsonBody(request);
      const newPin = String(body.newPin || '').trim();
      if (!/^\d{4,8}$/.test(newPin)) {
        return jsonResponse({ error: 'PIN must be 4 to 8 digits.' }, 400);
      }
      const db = await loadEdgeStore(env);
      db.adminPinHash = await hashPinPbkdf2(newPin);
      await saveEdgeSettings(env, db);
      return jsonResponse({ ok: true });
    }

    // 13. Admin Upload Video (Supabase Storage if 'uploads' bucket exists)
    if (method === 'POST' && pathname === '/api/admin/upload-video') {
      const contentType = (request.headers.get('content-type') || '').toLowerCase();
      const headerExt = (request.headers.get('x-video-ext') || '')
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
        return jsonResponse(
          { error: 'Unsupported video format. Please upload MP4, WebM, or MOV.' },
          400,
        );
      }

      const bytes = await request.arrayBuffer();
      if (!bytes || bytes.byteLength === 0) {
        return jsonResponse({ error: 'Please select a valid video file.' }, 400);
      }

      const sb = getSupabaseClient(env);
      const filename = `repair_video_${Date.now()}_${generateRandomHex(4)}.${ext}`;
      const { error: uploadErr } = await sb.storage
        .from('uploads')
        .upload(filename, bytes, {
          contentType: contentType || 'video/mp4',
          upsert: false,
        });
      if (uploadErr) {
        return jsonResponse(
          {
            error:
              'Create a public "uploads" Storage bucket in Supabase for video uploads, or paste a direct MP4 video URL below.',
          },
          400,
        );
      }
      const { data: pubData } = sb.storage.from('uploads').getPublicUrl(filename);
      return jsonResponse({ videoUrl: pubData.publicUrl });
    }

    // 14. Admin Settings PATCH
    if (method === 'PATCH' && pathname === '/api/admin/settings') {
      const body = await readJsonBody(request);
      const db = await loadEdgeStore(env);

      if (typeof body.offerTickerText === 'string') {
        db.settings.offerTickerText = body.offerTickerText.trim();
      }
      if (typeof body.offerTickerEnabled === 'boolean') {
        db.settings.offerTickerEnabled = body.offerTickerEnabled;
      }
      if (typeof body.offerScheduleStart === 'string') {
        db.settings.offerScheduleStart = body.offerScheduleStart.trim();
      }
      if (typeof body.offerScheduleEnd === 'string') {
        db.settings.offerScheduleEnd = body.offerScheduleEnd.trim();
      }
      if (typeof body.logoDataUrl === 'string') {
        if (body.logoDataUrl === '') {
          db.settings.logoUrl = '';
        } else if (body.logoDataUrl.startsWith('data:image/')) {
          db.settings.logoUrl = sanitizeImageDataUrl(body.logoDataUrl);
        }
      }
      if (typeof body.heroBannerDataUrl === 'string') {
        if (body.heroBannerDataUrl === '') {
          db.settings.heroBannerUrl = '';
        } else if (body.heroBannerDataUrl.startsWith('data:image/')) {
          db.settings.heroBannerUrl = sanitizeImageDataUrl(body.heroBannerDataUrl);
        }
      }
      if (
        body.referralRewardType === 'points' ||
        body.referralRewardType === 'wallet'
      ) {
        db.settings.referralRewardType = body.referralRewardType;
      }
      if (body.referralRewardReferrer !== undefined) {
        db.settings.referralRewardReferrer = Math.max(
          0,
          Math.round(Number(body.referralRewardReferrer) || 0),
        );
      }
      if (body.referralRewardFriend !== undefined) {
        db.settings.referralRewardFriend = Math.max(
          0,
          Math.round(Number(body.referralRewardFriend) || 0),
        );
      }
      if (Array.isArray(body.loyaltyTiers)) {
        const cleanedTiers: LoyaltyTierConfig[] = body.loyaltyTiers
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
            await upsertEdgeCustomer(env, cust, db);
          }
        }
      }
      if (body.repairBanner && typeof body.repairBanner === 'object') {
        const rb = body.repairBanner as Record<string, unknown>;
        const current =
          db.settings.repairBanner ?? cloneDefaultRepairBanner();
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

      await saveEdgeSettings(env, db);
      return jsonResponse({ settings: db.settings });
    }

    // 15. Admin Dynamic Sub-Category Manager
    if (pathname === '/api/admin/categories/subcategory') {
      const body = await readJsonBody(request);
      const category = sanitizeCategory(String(body.category || ''));
      const subcategory = String(body.subcategory || '').trim();

      if (method === 'POST') {
        if (!subcategory || subcategory.length < 2) {
          return jsonResponse(
            { error: 'Sub-category name must be at least 2 characters.' },
            400,
          );
        }
        const db = await loadEdgeStore(env);
        const target = db.categoryTaxonomy.find((c) => c.category === category);
        if (!target) {
          return jsonResponse({ error: 'Category not found.' }, 404);
        }
        if (
          target.subcategories.some(
            (s) => s.toLowerCase() === subcategory.toLowerCase(),
          )
        ) {
          return jsonResponse(
            { error: `${subcategory} already exists under ${category}.` },
            409,
          );
        }
        target.subcategories.push(subcategory);
        await saveEdgeSettings(env, db);
        return jsonResponse({ categoryTaxonomy: db.categoryTaxonomy }, 201);
      }

      if (method === 'DELETE') {
        const db = await loadEdgeStore(env);
        const target = db.categoryTaxonomy.find((c) => c.category === category);
        if (!target) {
          return jsonResponse({ error: 'Category not found.' }, 404);
        }
        if (target.subcategories.length <= 1) {
          return jsonResponse(
            { error: 'Keep at least one sub-category per department.' },
            400,
          );
        }
        target.subcategories = target.subcategories.filter(
          (s) => s.toLowerCase() !== subcategory.toLowerCase(),
        );
        await saveEdgeSettings(env, db);
        return jsonResponse({ categoryTaxonomy: db.categoryTaxonomy });
      }
    }

    // 16. Admin AI Analyze Product
    if (method === 'POST' && pathname === '/api/admin/analyze-product') {
      const body = await readJsonBody(request);
      const imageDataUrl = String(body.imageDataUrl || '');
      const match =
        /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
          imageDataUrl,
        );
      if (!match) {
        return jsonResponse(
          { error: 'Please upload a valid PNG, JPEG, or WebP product photo.' },
          400,
        );
      }

      const apiKey = env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return jsonResponse(
          { error: 'GEMINI_API_KEY is not configured in Cloudflare environment.' },
          500,
        );
      }

      const db = await loadEdgeStore(env);
      const taxonomyList = db.categoryTaxonomy
        .map((t) => `- ${t.category}: ${t.subcategories.join(', ')}`)
        .join('\n');

      const rawText = await callGeminiRest(apiKey, 'gemini-4-hydrogen', {
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: match[1],
                  data: match[2],
                },
              },
              {
                text: `You are the catalog assistant for "Ravi Mobile & Electronic", Pondi Kala (Beohari), Shahdol, MP.
Analyze this single product photo carefully and generate complete Indian retail catalog details as JSON with keys:
- title: Catchy Hindi/English product title
- category: MUST be strictly one of: "Mobiles", "Accessories", "Fashion", "Electronics & Solar"
- subcategory: Pick the closest match from:
${taxonomyList}
- description: Clear 2-sentence Hindi/English (Hinglish) customer-friendly description.
- specs: Array of 4 short key specification bullets.
- mrp: Realistic Indian retail MRP in INR (integer).
- discountPercent: Realistic retail discount percentage (integer 5 to 50).
- qrDiscountPercent: Suggested Loyalty QR Card extra discount percentage (integer 5 to 25).
- ramStorage, battery, size, material, wattageCapacity, compatibility, color, warranty (strings, empty if N/A).`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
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

      return jsonResponse({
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
    }

    // 17. Admin Products CRUD
    if (method === 'POST' && pathname === '/api/admin/products') {
      const body = await readJsonBody(request);
      const title = String(body.title || '').trim();
      const category = sanitizeCategory(String(body.category || ''));
      const subcategory = String(body.subcategory || 'Android').trim();
      const description = String(body.description || '').trim();
      const specs = Array.isArray(body.specs)
        ? body.specs.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      const rawAttrs =
        body.attributes && typeof body.attributes === 'object'
          ? (body.attributes as Record<string, unknown>)
          : {};
      const attributes: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawAttrs)) {
        if (typeof v === 'string' && v.trim()) {
          attributes[k] = v.trim();
        }
      }

      const mrp = Math.max(1, Math.round(Number(body.mrp) || 0));
      const price = Math.max(1, Math.round(Number(body.price) || mrp));
      const qrDiscountPercent = Math.min(
        25,
        Math.max(5, Math.round(Number(body.qrDiscountPercent) || 10)),
      );
      const isFeatured = Boolean(body.isFeatured);
      const featuredPriority = Math.max(
        1,
        Math.round(Number(body.featuredPriority) || 10),
      );

      if (!title || !mrp || !price) {
        return jsonResponse(
          { error: 'Title, MRP, and Price are required.' },
          400,
        );
      }

      let imageUrl = String(body.imageUrl || '').trim();
      if (imageUrl.startsWith('data:image/')) {
        imageUrl = sanitizeImageDataUrl(imageUrl);
      } else if (!imageUrl) {
        imageUrl = 'svg:generic';
      }

      const db = await loadEdgeStore(env);
      const sb = getSupabaseClient(env);
      const id = crypto.randomUUID();
      db.productExtras[id] = { attributes, featuredPriority };

      const { data, error } = await sb
        .from('products')
        .insert({
          id,
          name: title,
          category,
          sub_category: subcategory,
          description:
            description || 'Available at Ravi Mobile & Electronic, Pondi Kala.',
          specs: specs.length > 0 ? specs : ['Genuine Product'],
          mrp,
          sale_price: price,
          qr_discount_percent: qrDiscountPercent,
          image_url: imageUrl,
          in_stock: body.inStock !== false,
          is_featured: isFeatured,
          created_at: new Date().toISOString(),
        })
        .select('*')
        .single();
      if (error) throw error;

      const saved = mapProductRow(
        data as Record<string, unknown>,
        db.productExtras[id],
      );
      await saveEdgeSettings(env, db);
      return jsonResponse({ product: saved }, 201);
    }

    if (pathname.startsWith('/api/admin/products/')) {
      const id = decodeURIComponent(pathname.slice('/api/admin/products/'.length));
      const db = await loadEdgeStore(env);
      const sb = getSupabaseClient(env);

      if (method === 'PATCH') {
        const product = db.products.find((p) => p.id === id);
        if (!product) {
          return jsonResponse({ error: 'Product not found.' }, 404);
        }
        const body = await readJsonBody(request);
        if (typeof body.title === 'string' && body.title.trim()) {
          product.title = body.title.trim();
        }
        if (typeof body.category === 'string') {
          product.category = sanitizeCategory(body.category);
        }
        if (typeof body.subcategory === 'string' && body.subcategory.trim()) {
          product.subcategory = body.subcategory.trim();
        }
        if (typeof body.description === 'string') {
          product.description = body.description.trim();
        }
        if (Array.isArray(body.specs)) {
          product.specs = body.specs.map((s: unknown) => String(s).trim()).filter(Boolean);
        }
        if (body.attributes && typeof body.attributes === 'object') {
          const cleaned: Record<string, string> = {};
          for (const [k, v] of Object.entries(
            body.attributes as Record<string, unknown>,
          )) {
            if (typeof v === 'string' && v.trim()) cleaned[k] = v.trim();
          }
          product.attributes = cleaned;
        }
        if (typeof body.mrp === 'number' && body.mrp > 0) {
          product.mrp = Math.round(body.mrp);
        }
        if (typeof body.price === 'number' && body.price > 0) {
          product.price = Math.round(body.price);
        }
        if (typeof body.qrDiscountPercent === 'number') {
          product.qrDiscountPercent = Math.min(
            25,
            Math.max(5, Math.round(body.qrDiscountPercent)),
          );
        }
        if (typeof body.imageUrl === 'string' && body.imageUrl.trim()) {
          const rawImg = body.imageUrl.trim();
          product.imageUrl = rawImg.startsWith('data:image/')
            ? sanitizeImageDataUrl(rawImg)
            : rawImg;
        }
        if (typeof body.inStock === 'boolean') {
          product.inStock = body.inStock;
        }
        if (typeof body.isFeatured === 'boolean') {
          product.isFeatured = body.isFeatured;
        }
        if (typeof body.featuredPriority === 'number') {
          product.featuredPriority = Math.max(
            1,
            Math.round(body.featuredPriority),
          );
        }

        db.productExtras[id] = {
          attributes: product.attributes,
          featuredPriority: product.featuredPriority,
        };

        const { data, error } = await sb
          .from('products')
          .update({
            name: product.title,
            category: product.category,
            sub_category: product.subcategory,
            description: product.description,
            specs: product.specs,
            mrp: product.mrp,
            sale_price: product.price,
            qr_discount_percent: product.qrDiscountPercent,
            image_url: product.imageUrl,
            in_stock: product.inStock,
            is_featured: Boolean(product.isFeatured),
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error) throw error;

        const updated = mapProductRow(
          data as Record<string, unknown>,
          db.productExtras[id],
        );
        await saveEdgeSettings(env, db);
        return jsonResponse({ product: updated });
      }

      if (method === 'DELETE') {
        const exists = db.products.some((p) => p.id === id);
        if (!exists) {
          return jsonResponse({ error: 'Product not found.' }, 404);
        }
        const { error } = await sb.from('products').delete().eq('id', id);
        if (error) throw error;
        delete db.productExtras[id];
        await saveEdgeSettings(env, db);
        return jsonResponse({ ok: true });
      }
    }

    // 18. Admin Analytics
    if (method === 'GET' && pathname === '/api/admin/analytics') {
      const range = String(url.searchParams.get('range') || '30D').toUpperCase();
      const db = await loadEdgeStore(env);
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
        (o) => new Date(o.createdAt).getTime() >= cutoffMs,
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

      return jsonResponse({
        range,
        totalRevenue,
        ordersCount,
        qrDiscountsGiven,
        totalProducts: db.products.length,
        activePincodes: db.pincodes.filter((p) => p.isActive).length,
        loyaltyUsersCount: db.customers.length,
        activeQrCardsCount: db.customers.filter((c) => c.isActive !== false)
          .length,
        series: buckets,
      });
    }

    // 19. Admin Customers GET, POST, PATCH
    if (method === 'GET' && pathname === '/api/admin/customers') {
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const db = await loadEdgeStore(env);
      let list = db.customers;
      if (q) {
        list = list.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.mobile.includes(q) ||
            c.qrId.toLowerCase().includes(q) ||
            c.referralCode.toLowerCase().includes(q),
        );
      }
      const sorted = [...list].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      return jsonResponse({ customers: sorted });
    }

    if (method === 'POST' && pathname === '/api/admin/customers') {
      const body = await readJsonBody(request);
      const name = String(body.name || '').trim();
      const mobile = String(body.mobile || '').replace(/\D/g, '');
      const walletBalance = Math.max(
        0,
        Math.round(Number(body.walletBalance) || 0),
      );
      const points = Math.max(0, Math.round(Number(body.points) || 50));
      const tierPercent = Math.min(
        25,
        Math.max(5, Math.round(Number(body.tierPercent) || 5)),
      );

      if (!name || name.length < 2) {
        return jsonResponse({ error: 'Customer name is required.' }, 400);
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        return jsonResponse(
          { error: 'Valid 10-digit mobile number is required.' },
          400,
        );
      }

      const db = await loadEdgeStore(env);
      const existing = db.customers.find((c) => c.mobile === mobile);
      if (existing) {
        return jsonResponse(
          { error: `Customer already exists with QR ID ${existing.qrId}.` },
          409,
        );
      }

      db.nextCustomerNumber += 1;
      const newCustomer: Customer = {
        id: crypto.randomUUID(),
        name,
        mobile,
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
      const saved = await upsertEdgeCustomer(env, newCustomer, db);
      return jsonResponse({ customer: saved }, 201);
    }

    if (method === 'PATCH' && pathname.startsWith('/api/admin/customers/')) {
      const id = decodeURIComponent(
        pathname.slice('/api/admin/customers/'.length),
      );
      const db = await loadEdgeStore(env);
      const customer = db.customers.find((c) => c.id === id);
      if (!customer) {
        return jsonResponse({ error: 'Customer not found.' }, 404);
      }
      const body = await readJsonBody(request);
      if (typeof body.walletDelta === 'number') {
        customer.walletBalance = Math.max(
          0,
          Math.round((customer.walletBalance || 0) + body.walletDelta),
        );
      } else if (typeof body.walletBalance === 'number') {
        customer.walletBalance = Math.max(0, Math.round(body.walletBalance));
      }
      if (typeof body.pointsDelta === 'number') {
        customer.points = Math.max(
          0,
          Math.round((customer.points || 0) + body.pointsDelta),
        );
      } else if (typeof body.points === 'number') {
        customer.points = Math.max(0, Math.round(body.points));
      }
      if (typeof body.tierPercent === 'number') {
        customer.tierPercent = Math.min(
          25,
          Math.max(5, Math.round(body.tierPercent)),
        );
      }
      if (typeof body.isActive === 'boolean') {
        customer.isActive = body.isActive;
      }
      const saved = await upsertEdgeCustomer(env, customer, db);
      return jsonResponse({ customer: saved });
    }

    // 20. Admin Pincodes POST, PATCH, DELETE
    if (method === 'POST' && pathname === '/api/admin/pincodes') {
      const body = await readJsonBody(request);
      const pincode = String(body.pincode || '').trim();
      const villageName = String(body.villageName || '').trim();
      const district: 'Shahdol' | 'Umaria' =
        body.district === 'Umaria' ? 'Umaria' : 'Shahdol';
      const deliveryCharge = Math.max(
        0,
        Math.round(Number(body.deliveryCharge) || 0),
      );
      const isActive = body.isActive !== false;

      if (!/^\d{6}$/.test(pincode) || !villageName) {
        return jsonResponse(
          { error: 'Valid 6-digit Pincode and Village/Area Name required.' },
          400,
        );
      }

      const db = await loadEdgeStore(env);
      if (db.pincodes.some((p) => p.pincode === pincode)) {
        return jsonResponse(
          { error: `Pincode ${pincode} is already added.` },
          409,
        );
      }

      const sb = getSupabaseClient(env);
      const { data, error } = await sb
        .from('service_pincodes')
        .insert({
          id: crypto.randomUUID(),
          pincode,
          area_name: villageName,
          district,
          delivery_charge: deliveryCharge,
          is_active: isActive,
        })
        .select('*')
        .single();
      if (error) throw error;

      const saved = mapPincodeRow(data as Record<string, unknown>);
      return jsonResponse({ pincode: saved }, 201);
    }

    if (pathname.startsWith('/api/admin/pincodes/')) {
      const id = decodeURIComponent(
        pathname.slice('/api/admin/pincodes/'.length),
      );
      const db = await loadEdgeStore(env);
      const sb = getSupabaseClient(env);

      if (method === 'PATCH') {
        const target = db.pincodes.find((p) => p.id === id);
        if (!target) {
          return jsonResponse({ error: 'Pincode not found.' }, 404);
        }
        const body = await readJsonBody(request);
        if (typeof body.isActive === 'boolean') {
          target.isActive = body.isActive;
        }
        if (typeof body.deliveryCharge === 'number') {
          target.deliveryCharge = Math.max(0, Math.round(body.deliveryCharge));
        }
        if (typeof body.villageName === 'string' && body.villageName.trim()) {
          target.villageName = body.villageName.trim();
        }
        const { data, error } = await sb
          .from('service_pincodes')
          .update({
            pincode: target.pincode,
            area_name: target.villageName,
            district: target.district,
            delivery_charge: target.deliveryCharge,
            is_active: target.isActive,
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error) throw error;

        return jsonResponse({
          pincode: mapPincodeRow(data as Record<string, unknown>),
        });
      }

      if (method === 'DELETE') {
        if (!db.pincodes.some((p) => p.id === id)) {
          return jsonResponse({ error: 'Pincode not found.' }, 404);
        }
        const { error } = await sb.from('service_pincodes').delete().eq('id', id);
        if (error) throw error;
        return jsonResponse({ ok: true });
      }
    }

    // 21. Admin Orders GET, Fraud Check, Status, Bill
    if (method === 'GET' && pathname === '/api/admin/orders') {
      const db = await loadEdgeStore(env);
      const enriched = db.orders.map((ord) => ({
        ...ord,
        fraudAnalysis:
          ord.fraudAnalysis ??
          evaluateOrderFraud(ord, db.orders, db.customers),
      }));
      return jsonResponse({ orders: enriched });
    }

    if (pathname.startsWith('/api/admin/orders/')) {
      const rest = pathname.slice('/api/admin/orders/'.length);
      const [rawId, action] = rest.split('/');
      const id = decodeURIComponent(rawId || '');
      const db = await loadEdgeStore(env);
      const order = db.orders.find((o) => o.id === id);

      if (method === 'POST' && action === 'fraud-check') {
        if (!order) {
          return jsonResponse({ error: 'Order not found.' }, 404);
        }
        const baseEval = evaluateOrderFraud(order, db.orders, db.customers);
        const sameMobileHistory = db.orders.filter(
          (o) => o.id !== order.id && o.mobile === order.mobile,
        );
        const apiKey = env.GEMINI_API_KEY?.trim();

        if (apiKey) {
          try {
            const rawText = await callGeminiRest(apiKey, 'gemini-4-hydrogen', {
              contents: [
                {
                  parts: [
                    {
                      text: `Evaluate e-commerce COD/UPI order fraud risk for a local electronics store in Pondi Kala (Beohari, Shahdol, MP).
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
                    },
                  ],
                },
              ],
              generationConfig: {
                responseMimeType: 'application/json',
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
            order.fraudAnalysis = {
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
          } catch {
            order.fraudAnalysis = { ...baseEval, aiReviewed: true };
          }
        } else {
          order.fraudAnalysis = { ...baseEval, aiReviewed: true };
        }

        const updated = await updateEdgeOrder(env, order, db);
        return jsonResponse({ order: updated });
      }

      if (method === 'PATCH' && action === 'status') {
        if (!order) {
          return jsonResponse({ error: 'Order not found.' }, 404);
        }
        const body = await readJsonBody(request);
        const status = String(body.status || '') as OrderStatus;
        if (!ORDER_STATUS_STEPS.includes(status)) {
          return jsonResponse({ error: 'Invalid order status.' }, 400);
        }
        order.status = status;
        order.updatedAt = new Date().toISOString();
        const updated = await updateEdgeOrder(env, order, db);
        return jsonResponse({ order: updated });
      }

      if (method === 'PATCH' && action === 'bill') {
        if (!order) {
          return jsonResponse({ error: 'Order / Bill not found.' }, 404);
        }
        const body = await readJsonBody(request);
        if (typeof body.customerName === 'string' && body.customerName.trim()) {
          order.customerName = body.customerName.trim();
        }
        if (typeof body.address === 'string' && body.address.trim()) {
          order.address = body.address.trim();
        }
        if (body.paymentMethod === 'COD' || body.paymentMethod === 'UPI') {
          order.paymentMethod = body.paymentMethod;
        }

        const rawItems = Array.isArray(body.items) ? body.items : order.items;
        const cleanedItems: Order['items'] = (
          rawItems as Record<string, unknown>[]
        )
          .map((item, idx) => ({
            productId: String(item?.productId || `custom-${idx + 1}`),
            title: String(item?.title || 'Store Item').trim() || 'Store Item',
            price: Math.max(0, Math.round(Number(item?.price) || 0)),
            quantity: Math.max(
              1,
              Math.min(100, Math.round(Number(item?.quantity) || 1)),
            ),
            qrDiscountPercent: Math.min(
              25,
              Math.max(0, Math.round(Number(item?.qrDiscountPercent) || 0)),
            ),
            imageUrl: String(item?.imageUrl || 'svg:generic'),
          }))
          .filter((i) => i.title.length > 0);

        if (cleanedItems.length === 0) {
          return jsonResponse(
            { error: 'Bill must contain at least one item.' },
            400,
          );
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
                  (item.price * item.quantity * (item.qrDiscountPercent || 0)) /
                    100,
                ),
              0,
            )
          : 0;
        order.qrDiscountAmount =
          typeof body.qrDiscountAmount === 'number'
            ? Math.max(0, Math.round(body.qrDiscountAmount))
            : computedQrDiscount;

        if (typeof body.extraDiscount === 'number') {
          order.extraDiscount = Math.max(0, Math.round(body.extraDiscount));
        }
        if (typeof body.deliveryCharge === 'number') {
          order.deliveryCharge = Math.max(0, Math.round(body.deliveryCharge));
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

        const updated = await updateEdgeOrder(env, order, db);
        return jsonResponse({ order: updated });
      }
    }

    // 22. Admin Offline Counter QR Billing
    if (method === 'POST' && pathname === '/api/admin/offline-sale') {
      const body = await readJsonBody(request);
      const qrId = String(body.qrId || '').trim().toUpperCase();
      const amount = Math.max(1, Math.round(Number(body.amount) || 0));
      const itemTitle =
        String(body.itemName || body.itemTitle || '').trim() ||
        'In-Store Counter Purchase (QR Loyalty Bill)';
      const db = await loadEdgeStore(env);
      const customer = db.customers.find(
        (c) =>
          c.qrId.toUpperCase() === qrId ||
          c.mobile === qrId ||
          c.referralCode.toUpperCase() === qrId,
      );
      if (!customer) {
        return jsonResponse({ error: 'Customer QR ID not found.' }, 404);
      }
      if (customer.isActive === false) {
        return jsonResponse(
          {
            error:
              'This Loyalty QR Card is currently blocked. Unblock it in Card tab first.',
          },
          403,
        );
      }

      const requestedPct = Number(body.discountPercent);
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

      const savedCustomer = await upsertEdgeCustomer(env, customer, db);

      const orderNumber = `RME-${db.nextOrderNumber}`;
      db.nextOrderNumber += 1;
      const now = new Date().toISOString();

      const counterOrder = await insertEdgeOrder(
        env,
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
          paymentMethod: body.paymentMethod === 'UPI' ? 'UPI' : 'COD',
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

      return jsonResponse({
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
    }

    return jsonResponse({ error: `API route not found: ${method} ${pathname}` }, 404);
  } catch (err) {
    const supabaseHost = getSupabaseHostname(env);
    const extracted = extractEdgeError(err, supabaseHost);
    return jsonResponse(
      {
        error: extracted.error,
        ...(extracted.hostname ? { hostname: extracted.hostname } : {}),
        ...(extracted.code ? { code: extracted.code } : {}),
        ...(extracted.hint ? { hint: extracted.hint } : {}),
      },
      extracted.status,
    );
  }
}
