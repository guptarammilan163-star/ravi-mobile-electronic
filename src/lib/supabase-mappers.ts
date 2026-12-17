import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_DELIVERY_PINCODE_RULES,
  DEFAULT_LOYALTY_TIERS,
  DEFAULT_REPAIR_BANNER_SETTINGS,
  DEFAULT_REPAIR_PARTS,
  normalizeFeaturedProductsLimit,
  normalizePincode,
  normalizeStoreCardDiscountPercent,
  parseDeliveryPincodeEntries,
  type CategoryTaxonomy,
  type Customer,
  type LoyaltyTierConfig,
  type MainCategory,
  type OfflineSale,
  type Order,
  type OrderFraudAnalysis,
  type OrderItem,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type ProductReview,
  type RepairBannerSettings,
  type ServicePincode,
  type ServicePincodeRule,
  type StoreSettings,
} from '../types.ts';

export interface CustomerExtraMeta {
  qrId: string;
  points: number;
  totalSavings: number;
  username?: string;
  address?: string;
  passwordHash?: string;
}

export interface ProductExtraMeta {
  attributes?: Record<string, string>;
  featuredPriority?: number;
  images?: string[];
  colors?: string[];
}

export interface PendingOtpMeta {
  digest: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

export interface AdminLockoutMeta {
  attempts: number;
  lockedUntil: number;
}

export interface StoreSettingsMetaJson {
  repairBanner?: RepairBannerSettings;
  offerScheduleStart?: string;
  offerScheduleEnd?: string;
  referralRewardType?: 'points' | 'wallet';
  referralRewardFriend?: number;
  loyaltyTiers?: LoyaltyTierConfig[];
  categoryTaxonomy?: CategoryTaxonomy[];
  deliveryPincodes?: Array<string | ServicePincodeRule>;
  featuredProductsLimit?: number;
  storeCardDiscountPercent?: number;
  defaultPincodesSeeded?: boolean;
  adminPinHash?: string | null;
  adminLockout?: AdminLockoutMeta;
  offlineSales?: OfflineSale[];
  nextCustomerNumber?: number;
  nextOrderNumber?: number;
  customerExtras?: Record<string, CustomerExtraMeta>;
  productExtras?: Record<string, ProductExtraMeta>;
  productReviews?: ProductReview[];
  pendingOtps?: Record<string, PendingOtpMeta>;
}

export function sanitizeCategory(raw: string): MainCategory {
  const normalized = String(raw || '').trim().toLowerCase();
  const matched = DEFAULT_CATEGORY_TAXONOMY.find(
    (c) => c.category.toLowerCase() === normalized,
  );
  if (matched) return matched.category;
  if (normalized.includes('kid') || normalized.includes('toy')) {
    return 'Kids & Toys';
  }
  return 'Accessories';
}

export function parseStoreSettingsMeta(raw: unknown): StoreSettingsMetaJson {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as StoreSettingsMetaJson;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as StoreSettingsMetaJson;
      }
    } catch {
      // ignore
    }
  }
  return {};
}

export function mapSettingsRow(row: Record<string, unknown> | null | undefined): {
  settings: StoreSettings;
  meta: StoreSettingsMetaJson;
} {
  const meta = parseStoreSettingsMeta(row?.repairing_items);
  const repairBanner: RepairBannerSettings = {
    ...DEFAULT_REPAIR_BANNER_SETTINGS,
    ...(meta.repairBanner ?? {}),
    parts:
      meta.repairBanner?.parts && meta.repairBanner.parts.length > 0
        ? meta.repairBanner.parts
        : DEFAULT_REPAIR_PARTS.map((p) => ({ ...p })),
  };

  const rawSavedPins = Array.isArray(meta.deliveryPincodes)
    ? meta.deliveryPincodes
    : Array.isArray(row?.delivery_pincodes)
      ? (row.delivery_pincodes as unknown[])
      : [];
  const mergedRuleMap = new Map<string, ServicePincodeRule>();
  for (const defRule of DEFAULT_DELIVERY_PINCODE_RULES) {
    mergedRuleMap.set(normalizePincode(defRule.pincode), { ...defRule });
  }
  for (const savedRule of parseDeliveryPincodeEntries(rawSavedPins)) {
    mergedRuleMap.set(normalizePincode(savedRule.pincode), savedRule);
  }
  const mergedDeliveryPincodes = Array.from(mergedRuleMap.values()).sort(
    (a, b) => a.pincode.localeCompare(b.pincode),
  );

  const settings: StoreSettings = {
    offerTickerText:
      typeof row?.marquee_text === 'string' && row.marquee_text.trim()
        ? row.marquee_text
        : '🎉 Offer: QR Card se kharidari par payein 5% se 25% tak ki chhoot! | Pondi Kala & Beohari me Fast Delivery | 0% मोबाइल फाइनेंस सुविधा उपलब्ध है',
    offerTickerEnabled:
      typeof row?.marquee_active === 'boolean' ? row.marquee_active : true,
    offerScheduleStart: meta.offerScheduleStart || '',
    offerScheduleEnd: meta.offerScheduleEnd || '',
    logoUrl: typeof row?.logo_url === 'string' ? row.logo_url : '',
    heroBannerUrl:
      typeof row?.hero_banner_url === 'string' ? row.hero_banner_url : '',
    referralRewardType:
      meta.referralRewardType === 'wallet' ? 'wallet' : 'points',
    referralRewardReferrer:
      row?.referral_reward_amount !== undefined &&
      row?.referral_reward_amount !== null
        ? Number(row.referral_reward_amount)
        : 100,
    referralRewardFriend:
      meta.referralRewardFriend !== undefined ? meta.referralRewardFriend : 50,
    loyaltyTiers:
      meta.loyaltyTiers && meta.loyaltyTiers.length > 0
        ? meta.loyaltyTiers
        : DEFAULT_LOYALTY_TIERS.map((t) => ({ ...t })),
    repairBanner,
    deliveryPincodes: mergedDeliveryPincodes,
    featuredProductsLimit: normalizeFeaturedProductsLimit(
      meta.featuredProductsLimit,
    ),
    storeCardDiscountPercent: normalizeStoreCardDiscountPercent(
      meta.storeCardDiscountPercent,
    ),
  };

  return { settings, meta };
}

export function mapProductRow(
  row: Record<string, unknown>,
  extra?: ProductExtraMeta,
): Product {
  const mrp = Math.max(1, Math.round(Number(row.mrp) || 0));
  const price = Math.max(1, Math.round(Number(row.sale_price ?? mrp) || mrp));
  const discountPercent = Math.max(
    0,
    Math.min(90, Math.round(((mrp - price) / mrp) * 100)),
  );
  let specs: string[] = [];
  if (Array.isArray(row.specs)) {
    specs = row.specs.map((s) => String(s)).filter(Boolean);
  } else if (typeof row.specs === 'string') {
    try {
      const parsed = JSON.parse(row.specs);
      if (Array.isArray(parsed)) specs = parsed.map((s) => String(s));
    } catch {
      specs = row.specs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  const coverImage = String(row.image_url || 'svg:generic');
  const rawImages = Array.isArray(row.images)
    ? (row.images as unknown[]).map(String)
    : Array.isArray(extra?.images)
      ? extra.images
      : [];
  const mergedImages = Array.from(
    new Set(
      [...rawImages, coverImage]
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => Boolean(u) && !(u === 'svg:generic' && rawImages.length > 0)),
    ),
  ).slice(0, 5);
  const resolvedCover = mergedImages[0] || coverImage || 'svg:generic';

  const rawColors = Array.isArray(row.colors)
    ? (row.colors as unknown[]).map(String)
    : Array.isArray(extra?.colors)
      ? extra.colors
      : [];
  const cleanedColors = Array.from(
    new Set(rawColors.map((c) => String(c).trim()).filter(Boolean)),
  );

  return {
    id: String(row.id),
    title: String(row.name || 'Store Product'),
    category: sanitizeCategory(String(row.category || 'Accessories')),
    subcategory: String(row.sub_category || 'General'),
    description: String(row.description || ''),
    specs,
    attributes: extra?.attributes,
    mrp,
    price,
    discountPercent,
    qrDiscountPercent: Math.min(
      25,
      Math.max(5, Math.round(Number(row.qr_discount_percent) || 10)),
    ),
    imageUrl: resolvedCover,
    ...(mergedImages.length > 0 ? { images: mergedImages } : {}),
    ...(cleanedColors.length > 0 ? { colors: cleanedColors } : {}),
    inStock: row.in_stock !== false,
    isFeatured: Boolean(row.is_featured),
    featuredPriority: extra?.featuredPriority ?? (row.is_featured ? 1 : 10),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function mapProductReviewRow(
  row: Record<string, unknown>,
): ProductReview {
  const rawPhotos = Array.isArray(row.photos)
    ? (row.photos as unknown[]).map((p) => String(p).trim()).filter(Boolean)
    : [];
  return {
    id: String(row.id),
    productId: String(row.product_id || row.productId || ''),
    customerId: row.customer_id
      ? String(row.customer_id)
      : row.customerId
        ? String(row.customerId)
        : undefined,
    customerName: String(
      row.customer_name || row.customerName || 'Verified Customer',
    ),
    customerMobile: row.customer_mobile
      ? String(row.customer_mobile)
      : row.customerMobile
        ? String(row.customerMobile)
        : undefined,
    rating: Math.min(5, Math.max(1, Math.round(Number(row.rating) || 5))),
    comment: String(row.comment || '').trim(),
    ...(rawPhotos.length > 0 ? { photos: rawPhotos.slice(0, 3) } : {}),
    verifiedBuyer: Boolean(row.verified_buyer ?? row.verifiedBuyer),
    createdAt: String(
      row.created_at || row.createdAt || new Date().toISOString(),
    ),
  };
}

export function mapPincodeRow(row: Record<string, unknown>): ServicePincode {
  return {
    id: String(row.id),
    pincode: normalizePincode(row.pincode),
    villageName: String(row.area_name || ''),
    district: row.district === 'Umaria' ? 'Umaria' : 'Shahdol',
    deliveryCharge: Math.max(0, Math.round(Number(row.delivery_charge) || 0)),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function mapCustomerRow(
  row: Record<string, unknown>,
  extra?: CustomerExtraMeta,
): Customer {
  const id = String(row.id);
  const phone = String(row.phone || '');
  const rawQr =
    typeof row.unique_qr_id === 'string' ? row.unique_qr_id.trim() : '';
  const referralCode = String(
    row.referral_code ||
      `RAVI${phone.slice(-4) || id.slice(0, 4).toUpperCase()}`,
  );
  const qrId =
    rawQr ||
    extra?.qrId ||
    `RME-${phone.slice(-4) || id.slice(0, 4).toUpperCase()}`;
  const username =
    extra?.username ||
    (typeof row.username === 'string' && row.username.trim()
      ? row.username.trim().toLowerCase()
      : undefined);
  const address =
    extra?.address ||
    (typeof row.address === 'string' && row.address.trim()
      ? row.address.trim()
      : undefined);

  return {
    id,
    name: String(row.name || 'Customer'),
    mobile: phone,
    ...(username ? { username } : {}),
    ...(address ? { address } : {}),
    qrId,
    referralCode,
    referredBy: row.referred_by ? String(row.referred_by) : undefined,
    points: extra?.points ?? 50,
    walletBalance: Math.max(0, Math.round(Number(row.wallet_balance) || 0)),
    tierPercent: Math.min(
      25,
      Math.max(5, Math.round(Number(row.custom_discount_percent) || 5)),
    ),
    visitsCount: Math.max(0, Math.round(Number(row.total_visits) || 0)),
    totalSavings: extra?.totalSavings ?? 0,
    isActive: row.is_blocked !== true,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function mapOrderRow(row: Record<string, unknown>): Order {
  const rawItems = row.items;
  let lineItems: OrderItem[] = [];
  let meta: Record<string, unknown> = {};

  if (Array.isArray(rawItems)) {
    lineItems = rawItems as OrderItem[];
  } else if (rawItems && typeof rawItems === 'object') {
    const obj = rawItems as Record<string, unknown>;
    if (Array.isArray(obj.lineItems)) {
      lineItems = obj.lineItems as OrderItem[];
    }
    if (obj.meta && typeof obj.meta === 'object') {
      meta = obj.meta as Record<string, unknown>;
    }
  }

  const computedSubtotal = lineItems.reduce(
    (s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1),
    0,
  );
  const id = String(row.id);
  const createdAt = String(row.created_at || new Date().toISOString());
  const rawBillNo =
    typeof row.bill_number === 'string' ? row.bill_number.trim() : '';
  const rawQrUsed =
    typeof row.qr_id_used === 'string' ? row.qr_id_used.trim() : '';

  return {
    id,
    orderNumber:
      rawBillNo ||
      (typeof meta.orderNumber === 'string' && meta.orderNumber
        ? meta.orderNumber
        : `RME-${id.slice(0, 4).toUpperCase()}`),
    customerId:
      typeof meta.customerId === 'string' ? meta.customerId : undefined,
    customerName: String(row.customer_name || 'Customer'),
    mobile: String(row.customer_phone || ''),
    address: String(row.address || ''),
    pincode: normalizePincode(row.pincode),
    villageName:
      typeof meta.villageName === 'string' && meta.villageName
        ? meta.villageName
        : 'Pondi Kala / Beohari',
    items: lineItems,
    subtotal:
      typeof meta.subtotal === 'number' ? meta.subtotal : computedSubtotal,
    qrCodeUsed:
      rawQrUsed ||
      (typeof meta.qrCodeUsed === 'string' ? meta.qrCodeUsed : undefined),
    qrDiscountAmount:
      Number(meta.qrDiscountAmount) || Number(row.discount_applied) || 0,
    pointsRedeemed: Number(meta.pointsRedeemed) || 0,
    walletRedeemed: Number(meta.walletRedeemed) || 0,
    extraDiscount: Number(meta.extraDiscount) || 0,
    deliveryCharge: Math.max(0, Math.round(Number(row.delivery_charge) || 0)),
    totalAmount: Math.max(0, Math.round(Number(row.total_amount) || 0)),
    paymentMethod: (meta.paymentMethod === 'UPI' ? 'UPI' : 'COD') as PaymentMethod,
    status: (row.status || 'Order Placed') as OrderStatus,
    fraudAnalysis: meta.fraudAnalysis as OrderFraudAnalysis | undefined,
    createdAt,
    updatedAt:
      typeof meta.updatedAt === 'string' ? meta.updatedAt : createdAt,
  };
}
