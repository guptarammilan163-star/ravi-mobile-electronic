import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_DELIVERY_PINCODES,
  DEFAULT_ESTIMATED_DELIVERY_TIME,
  DEFAULT_LOYALTY_TIERS,
  DEFAULT_REPAIR_BANNER_SETTINGS,
  mergeDeliveryPincodeCodes,
  mergeWithDefaultServicePincodes,
  normalizePincode,
  type CategoryTaxonomy,
  type Customer,
  type OfflineSale,
  type Order,
  type Product,
  type ProductReview,
  type ServicePincode,
  type StoreSettings,
} from '../types.ts';
import {
  mapCustomerRow,
  mapOrderRow,
  mapPincodeRow,
  mapProductReviewRow,
  mapProductRow,
  mapSettingsRow,
  type AdminLockoutMeta,
  type CustomerExtraMeta,
  type PendingOtpMeta,
  type ProductExtraMeta,
  type StoreSettingsMetaJson,
} from './supabase-mappers.ts';
import { SEED_PRODUCTS } from './seed-products.ts';

export interface StoreDatabase {
  settings: StoreSettings;
  categoryTaxonomy: CategoryTaxonomy[];
  products: Product[];
  pincodes: ServicePincode[];
  customers: Customer[];
  orders: Order[];
  reviews: ProductReview[];
  offlineSales: OfflineSale[];
  adminPinHash: string | null;
  adminLockout: AdminLockoutMeta;
  nextCustomerNumber: number;
  nextOrderNumber: number;
}

let supabaseClient: SupabaseClient | null = null;
let cachedDb: StoreDatabase | null = null;
let inFlightRefresh: Promise<StoreDatabase> | null = null;
let customerExtrasMap: Record<string, CustomerExtraMeta> = {};
let productExtrasMap: Record<string, ProductExtraMeta> = {};
let pendingOtpsMap: Record<string, PendingOtpMeta> = {};

export function getSupabaseServer(): SupabaseClient {
  if (supabaseClient) return supabaseClient;
  const url = String(process.env.SUPABASE_URL || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
    .replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_ANON_KEY || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY must be set in .env');
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Invalid protocol');
    }
  } catch {
    throw new Error(`Invalid SUPABASE_URL configured ("${url.slice(0, 48)}").`);
  }
  supabaseClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabaseClient;
}

export function hashPin(pin: string, salt?: string): string {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const iterations = 100000;
  const derived = crypto
    .pbkdf2Sync(pin, Buffer.from(actualSalt, 'hex'), iterations, 32, 'sha256')
    .toString('hex');
  return `pbkdf2$${iterations}$${actualSalt}$${derived}`;
}

export function verifyPinHash(pin: string, storedHash: string): boolean {
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]) || 100000;
    const salt = Buffer.from(parts[2], 'hex');
    const keyBuf = Buffer.from(parts[3], 'hex');
    const derived = crypto.pbkdf2Sync(pin, salt, iterations, keyBuf.length, 'sha256');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(pin, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function buildMetaJson(db: StoreDatabase): StoreSettingsMetaJson {
  return {
    repairBanner:
      db.settings.repairBanner ?? structuredClone(DEFAULT_REPAIR_BANNER_SETTINGS),
    offerScheduleStart: db.settings.offerScheduleStart || '',
    offerScheduleEnd: db.settings.offerScheduleEnd || '',
    referralRewardType:
      db.settings.referralRewardType === 'wallet' ? 'wallet' : 'points',
    referralRewardFriend: db.settings.referralRewardFriend ?? 50,
    loyaltyTiers:
      db.settings.loyaltyTiers && db.settings.loyaltyTiers.length > 0
        ? db.settings.loyaltyTiers
        : structuredClone(DEFAULT_LOYALTY_TIERS),
    categoryTaxonomy: db.categoryTaxonomy,
    deliveryPincodes: mergeDeliveryPincodeCodes(
      db.pincodes,
      db.settings.deliveryPincodes,
    ),
    defaultPincodesSeeded: true,
    adminPinHash: db.adminPinHash,
    adminLockout: db.adminLockout,
    offlineSales: db.offlineSales,
    nextCustomerNumber: db.nextCustomerNumber,
    nextOrderNumber: db.nextOrderNumber,
    customerExtras: customerExtrasMap,
    productExtras: productExtrasMap,
    productReviews: db.reviews,
    pendingOtps: pendingOtpsMap,
  };
}

function isMissingReviewsTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  const msg = String(e.message || '').toLowerCase();
  return (
    e.code === 'PGRST205' ||
    e.code === '42P01' ||
    msg.includes('product_reviews') ||
    msg.includes('does not exist')
  );
}

export async function refreshFromSupabase(): Promise<StoreDatabase> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    try {
      const sb = getSupabaseServer();

      const [settingsRes, prodRes, pinRes, custRes, ordRes, revRes] =
        await Promise.all([
          sb.from('store_settings').select('*').eq('id', 1).maybeSingle(),
          sb.from('products').select('*').order('created_at', { ascending: false }),
          sb.from('service_pincodes').select('*').order('pincode', { ascending: true }),
          sb.from('customers').select('*').order('created_at', { ascending: false }),
          sb.from('orders').select('*').order('created_at', { ascending: false }),
          sb.from('product_reviews').select('*').order('created_at', { ascending: false }),
        ]);

      if (settingsRes.error) throw settingsRes.error;
      if (prodRes.error) throw prodRes.error;
      if (pinRes.error) throw pinRes.error;
      if (custRes.error) throw custRes.error;
      if (ordRes.error) throw ordRes.error;
      if (revRes.error && !isMissingReviewsTableError(revRes.error)) {
        throw revRes.error;
      }

      const { settings, meta } = mapSettingsRow(
        (settingsRes.data as Record<string, unknown> | null) ?? undefined,
      );
      customerExtrasMap = { ...(meta.customerExtras ?? {}) };
      productExtrasMap = { ...(meta.productExtras ?? {}) };
      pendingOtpsMap = { ...(meta.pendingOtps ?? {}) };

      const reviewsFromTable =
        !revRes.error && Array.isArray(revRes.data)
          ? (revRes.data as Record<string, unknown>[]).map(mapProductReviewRow)
          : [];
      const reviews =
        reviewsFromTable.length > 0
          ? reviewsFromTable
          : Array.isArray(meta.productReviews)
            ? meta.productReviews
            : [];

  let productRows = (prodRes.data ?? []) as Record<string, unknown>[];

  // Initial catalog seed to Supabase if products table is empty
  if (productRows.length === 0) {
    const seededRows = SEED_PRODUCTS.map((p) => {
      const id = crypto.randomUUID();
      productExtrasMap[id] = {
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
    if (seedErr) {
      console.error('Supabase initial products seed failed:', seedErr);
    } else if (inserted) {
      productRows = inserted as Record<string, unknown>[];
    }
  }

  let pincodeRows = (pinRes.data ?? []) as Record<string, unknown>[];
  if (pincodeRows.length === 0 || !meta.defaultPincodesSeeded) {
    const existingPinSet = new Set(
      pincodeRows.map((r) => normalizePincode(r.pincode)),
    );
    const missingDefaults = DEFAULT_DELIVERY_PINCODES.filter(
      (def) => !existingPinSet.has(normalizePincode(def.pincode)),
    );
    if (missingDefaults.length > 0) {
      const { data: insertedPins, error: pinSeedErr } = await sb
        .from('service_pincodes')
        .insert(
          missingDefaults.map((def) => ({
            id: crypto.randomUUID(),
            pincode: normalizePincode(def.pincode),
            area_name: def.villageName,
            district: def.district,
            delivery_charge: def.deliveryCharge,
            is_active: def.isActive,
          })),
        )
        .select('*');
      if (!pinSeedErr && insertedPins) {
        pincodeRows = [...pincodeRows, ...(insertedPins as Record<string, unknown>[])];
      }
    }
  }

  const products = productRows.map((r) =>
    mapProductRow(r, productExtrasMap[String(r.id)]),
  );
  const rawPincodes = pincodeRows.map(mapPincodeRow);
  const pincodes = mergeWithDefaultServicePincodes(
    rawPincodes,
    settings.deliveryPincodes,
  );
  settings.deliveryPincodes = mergeDeliveryPincodeCodes(
    pincodes,
    settings.deliveryPincodes,
  );
  const customers = ((custRes.data ?? []) as Record<string, unknown>[]).map((r) =>
    mapCustomerRow(r, customerExtrasMap[String(r.id)]),
  );
  const orders = ((ordRes.data ?? []) as Record<string, unknown>[]).map(mapOrderRow);

  const mergedTaxonomy: CategoryTaxonomy[] = DEFAULT_CATEGORY_TAXONOMY.map(
    (defCat) => {
      const existing = meta.categoryTaxonomy?.find(
        (c) => c.category === defCat.category,
      );
      if (!existing) return structuredClone(defCat);
      const mergedSubs = [...existing.subcategories];
      for (const sub of defCat.subcategories) {
        if (!mergedSubs.includes(sub)) mergedSubs.push(sub);
      }
      return { category: defCat.category, subcategories: mergedSubs };
    },
  );

  cachedDb = {
    settings,
    categoryTaxonomy: mergedTaxonomy,
    products,
    pincodes,
    customers,
    orders,
    reviews,
    offlineSales: meta.offlineSales ?? [],
    adminPinHash: meta.adminPinHash ?? null,
    adminLockout: meta.adminLockout ?? { attempts: 0, lockedUntil: 0 },
    nextCustomerNumber: Math.max(
      meta.nextCustomerNumber ?? 1001,
      1001 + customers.length,
    ),
    nextOrderNumber: Math.max(meta.nextOrderNumber ?? 2401, 2401 + orders.length),
  };

      // Ensure store_settings row id=1 has structured repairing_items hydrated if needed
      if (!settingsRes.data || !meta.repairBanner || !meta.defaultPincodesSeeded) {
        await saveSettingsToSupabase(cachedDb);
      }

      return cachedDb;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function initSupabaseStore(): Promise<StoreDatabase> {
  return refreshFromSupabase();
}

export function loadStore(): StoreDatabase {
  if (!cachedDb) {
    throw new Error('Supabase store not initialized yet.');
  }
  return cachedDb;
}

export function saveStore(db: StoreDatabase): void {
  cachedDb = db;
}

export async function saveSettingsToSupabase(db: StoreDatabase): Promise<void> {
  cachedDb = db;
  const sb = getSupabaseServer();
  const rowPayload = {
    id: 1,
    marquee_text: db.settings.offerTickerText,
    marquee_active: db.settings.offerTickerEnabled,
    hero_banner_url: db.settings.heroBannerUrl || null,
    logo_url: db.settings.logoUrl || null,
    referral_reward_amount: db.settings.referralRewardReferrer ?? 100,
    repairing_items: buildMetaJson(db),
  };
  const { error } = await sb
    .from('store_settings')
    .upsert(rowPayload, { onConflict: 'id' });
  if (error) throw error;
}

export async function insertProductToSupabase(
  product: Product,
  db: StoreDatabase,
): Promise<Product> {
  const sb = getSupabaseServer();
  const id = crypto.randomUUID();
  const finalProduct: Product = { ...product, id };
  productExtrasMap[id] = {
    attributes: finalProduct.attributes,
    featuredPriority: finalProduct.featuredPriority,
    images: finalProduct.images,
    colors: finalProduct.colors,
  };

  const { data, error } = await sb
    .from('products')
    .insert({
      id,
      name: finalProduct.title,
      category: finalProduct.category,
      sub_category: finalProduct.subcategory,
      description: finalProduct.description,
      specs: finalProduct.specs,
      mrp: finalProduct.mrp,
      sale_price: finalProduct.price,
      qr_discount_percent: finalProduct.qrDiscountPercent,
      image_url: finalProduct.imageUrl,
      in_stock: finalProduct.inStock,
      is_featured: Boolean(finalProduct.isFeatured),
      created_at: finalProduct.createdAt,
    })
    .select('*')
    .single();
  if (error) throw error;

  const saved = mapProductRow(
    data as Record<string, unknown>,
    productExtrasMap[id],
  );
  db.products = [saved, ...db.products.filter((p) => p.id !== saved.id)];
  await saveSettingsToSupabase(db);
  return saved;
}

export async function updateProductInSupabase(
  product: Product,
  db: StoreDatabase,
): Promise<Product> {
  const sb = getSupabaseServer();
  productExtrasMap[product.id] = {
    attributes: product.attributes,
    featuredPriority: product.featuredPriority,
    images: product.images,
    colors: product.colors,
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
    .eq('id', product.id)
    .select('*')
    .single();
  if (error) throw error;

  const updated = mapProductRow(
    data as Record<string, unknown>,
    productExtrasMap[product.id],
  );
  db.products = db.products.map((p) => (p.id === updated.id ? updated : p));
  await saveSettingsToSupabase(db);
  return updated;
}

export async function deleteProductFromSupabase(
  id: string,
  db: StoreDatabase,
): Promise<void> {
  const sb = getSupabaseServer();
  const { error } = await sb.from('products').delete().eq('id', id);
  if (error) throw error;
  delete productExtrasMap[id];
  db.products = db.products.filter((p) => p.id !== id);
  await saveSettingsToSupabase(db);
}

export async function insertProductReviewToSupabase(
  reviewInput: Omit<ProductReview, 'id' | 'createdAt'>,
  db: StoreDatabase,
): Promise<ProductReview> {
  const sb = getSupabaseServer();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const fullReview: ProductReview = {
    ...reviewInput,
    id,
    createdAt,
  };

  const { data, error } = await sb
    .from('product_reviews')
    .insert({
      id,
      product_id: fullReview.productId,
      customer_id: fullReview.customerId ?? null,
      customer_name: fullReview.customerName,
      customer_mobile: fullReview.customerMobile ?? null,
      rating: fullReview.rating,
      comment: fullReview.comment,
      photos: fullReview.photos ?? [],
      verified_buyer: Boolean(fullReview.verifiedBuyer),
      created_at: createdAt,
    })
    .select('*')
    .single();

  if (!error && data) {
    const saved = mapProductReviewRow(data as Record<string, unknown>);
    db.reviews = [saved, ...db.reviews.filter((r) => r.id !== saved.id)];
    cachedDb = db;
    return saved;
  }

  if (error && !isMissingReviewsTableError(error)) {
    throw error;
  }

  // Automatic fallback inside Supabase store_settings JSONB when product_reviews table is absent
  db.reviews = [fullReview, ...db.reviews];
  await saveSettingsToSupabase(db);
  return fullReview;
}

export async function insertPincodeToSupabase(
  pin: Omit<ServicePincode, 'id'>,
  db: StoreDatabase,
): Promise<ServicePincode> {
  const sb = getSupabaseServer();
  const id = crypto.randomUUID();
  const normalizedPin = normalizePincode(pin.pincode);
  const resolvedArea = (pin.villageName || '').trim() || 'Local Service Area';
  const resolvedTime =
    (pin.estimatedDeliveryTime || '').trim() || DEFAULT_ESTIMATED_DELIVERY_TIME;
  const { data, error } = await sb
    .from('service_pincodes')
    .insert({
      id,
      pincode: normalizedPin,
      area_name: resolvedArea,
      district: pin.district,
      delivery_charge: pin.deliveryCharge,
      is_active: pin.isActive,
    })
    .select('*')
    .single();
  if (error) throw error;

  const saved: ServicePincode = {
    ...mapPincodeRow(data as Record<string, unknown>),
    estimatedDeliveryTime: resolvedTime,
  };
  db.pincodes = [
    ...db.pincodes.filter((p) => normalizePincode(p.pincode) !== saved.pincode),
    saved,
  ].sort((a, b) => a.pincode.localeCompare(b.pincode));
  db.settings.deliveryPincodes = mergeDeliveryPincodeCodes(
    db.pincodes,
    db.settings.deliveryPincodes,
  );
  await saveSettingsToSupabase(db);
  cachedDb = db;
  return saved;
}

export async function updatePincodeInSupabase(
  pin: ServicePincode,
  db: StoreDatabase,
): Promise<ServicePincode> {
  const sb = getSupabaseServer();
  const normalizedPin = normalizePincode(pin.pincode);
  const resolvedArea = (pin.villageName || '').trim() || 'Local Service Area';
  const resolvedTime =
    (pin.estimatedDeliveryTime || '').trim() || DEFAULT_ESTIMATED_DELIVERY_TIME;

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      pin.id,
    );

  let rowData: Record<string, unknown> | null = null;
  if (isUuid) {
    const { data, error } = await sb
      .from('service_pincodes')
      .update({
        pincode: normalizedPin,
        area_name: resolvedArea,
        district: pin.district,
        delivery_charge: pin.deliveryCharge,
        is_active: pin.isActive,
      })
      .eq('id', pin.id)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    rowData = (data as Record<string, unknown> | null) ?? null;
  }

  if (!rowData) {
    const { data, error } = await sb
      .from('service_pincodes')
      .insert({
        id: crypto.randomUUID(),
        pincode: normalizedPin,
        area_name: resolvedArea,
        district: pin.district,
        delivery_charge: pin.deliveryCharge,
        is_active: pin.isActive,
      })
      .select('*')
      .single();
    if (error) throw error;
    rowData = data as Record<string, unknown>;
  }

  const updated: ServicePincode = {
    ...mapPincodeRow(rowData),
    estimatedDeliveryTime: resolvedTime,
  };
  db.pincodes = db.pincodes.map((p) =>
    p.id === pin.id || normalizePincode(p.pincode) === updated.pincode
      ? updated
      : p,
  );
  db.settings.deliveryPincodes = mergeDeliveryPincodeCodes(
    db.pincodes,
    db.settings.deliveryPincodes,
  );
  await saveSettingsToSupabase(db);
  cachedDb = db;
  return updated;
}

export async function deletePincodeFromSupabase(
  id: string,
  db: StoreDatabase,
): Promise<void> {
  const sb = getSupabaseServer();
  const target = db.pincodes.find((p) => p.id === id);
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (isUuid) {
    const { error } = await sb.from('service_pincodes').delete().eq('id', id);
    if (error) throw error;
  }
  db.pincodes = db.pincodes.filter((p) => p.id !== id);
  if (target) {
    const removedCode = normalizePincode(target.pincode);
    db.settings.deliveryPincodes = parseAndFilterRemoved(
      db.settings.deliveryPincodes,
      removedCode,
    );
  }
  db.settings.deliveryPincodes = mergeDeliveryPincodeCodes(
    db.pincodes,
    db.settings.deliveryPincodes,
  );
  await saveSettingsToSupabase(db);
  cachedDb = db;
}

function parseAndFilterRemoved(
  entries: StoreSettings['deliveryPincodes'],
  removedCode: string,
) {
  return (entries ?? []).filter((entry) => {
    if (typeof entry === 'string' || typeof entry === 'number') {
      return normalizePincode(entry) !== removedCode;
    }
    return normalizePincode(entry?.pincode) !== removedCode;
  });
}

export function getCustomerPasswordHash(customerId: string): string | undefined {
  return customerExtrasMap[customerId]?.passwordHash;
}

export function setCustomerAuthMeta(
  customerId: string,
  authMeta: { username?: string; address?: string; passwordHash?: string },
): void {
  const existing = customerExtrasMap[customerId];
  customerExtrasMap[customerId] = {
    qrId: existing?.qrId || `RME-${Math.floor(1000 + Math.random() * 9000)}`,
    points: existing?.points ?? 50,
    totalSavings: existing?.totalSavings ?? 0,
    ...(authMeta.username ?? existing?.username
      ? { username: authMeta.username ?? existing?.username }
      : {}),
    ...(authMeta.address ?? existing?.address
      ? { address: authMeta.address ?? existing?.address }
      : {}),
    ...(authMeta.passwordHash ?? existing?.passwordHash
      ? { passwordHash: authMeta.passwordHash ?? existing?.passwordHash }
      : {}),
  };
}

export async function upsertCustomerInSupabase(
  customer: Customer,
  db: StoreDatabase,
  passwordHashOverride?: string,
): Promise<Customer> {
  const sb = getSupabaseServer();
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

  const existingExtra = customerExtrasMap[id];
  const resolvedUsername =
    customer.username?.trim().toLowerCase() || existingExtra?.username;
  const resolvedAddress = customer.address?.trim() || existingExtra?.address;
  const resolvedPasswordHash =
    passwordHashOverride ?? existingExtra?.passwordHash;

  customerExtrasMap[id] = {
    qrId: ensuredQrId,
    points: customer.points ?? 50,
    totalSavings: customer.totalSavings ?? 0,
    ...(resolvedUsername ? { username: resolvedUsername } : {}),
    ...(resolvedAddress ? { address: resolvedAddress } : {}),
    ...(resolvedPasswordHash ? { passwordHash: resolvedPasswordHash } : {}),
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
    customerExtrasMap[id],
  );
  const exists = db.customers.some((c) => c.id === saved.id);
  db.customers = exists
    ? db.customers.map((c) => (c.id === saved.id ? saved : c))
    : [saved, ...db.customers];
  await saveSettingsToSupabase(db);
  return saved;
}

export async function deleteCustomerFromSupabase(
  id: string,
  db: StoreDatabase,
): Promise<void> {
  const sb = getSupabaseServer();
  const { error } = await sb.from('customers').delete().eq('id', id);
  if (error) throw error;
  delete customerExtrasMap[id];
  db.customers = db.customers.filter((c) => c.id !== id);
  await saveSettingsToSupabase(db);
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

export async function insertOrderToSupabase(
  order: Omit<Order, 'id'>,
  db: StoreDatabase,
): Promise<Order> {
  const sb = getSupabaseServer();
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
  await saveSettingsToSupabase(db);
  return saved;
}

export async function updateOrderInSupabase(
  order: Order,
  db: StoreDatabase,
): Promise<Order> {
  const sb = getSupabaseServer();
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
  cachedDb = db;
  return updated;
}

export async function deleteOrderFromSupabase(
  id: string,
  db: StoreDatabase,
): Promise<void> {
  const sb = getSupabaseServer();
  const { error } = await sb.from('orders').delete().eq('id', id);
  if (error) throw error;

  db.orders = db.orders.filter((o) => o.id !== id);
  cachedDb = db;
}
