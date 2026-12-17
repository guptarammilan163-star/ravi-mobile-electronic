export type MainCategory =
  | 'Mobiles'
  | 'Accessories'
  | 'Fashion'
  | 'Electronics & Solar'
  | 'Kids & Toys';

export type OrderStatus =
  | 'Order Placed'
  | 'Packed'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type PaymentMethod = 'COD' | 'UPI';

export interface LoyaltyTierConfig {
  name: string;
  percent: number; // 5 to 25
  minVisits: number;
}

export const DEFAULT_LOYALTY_TIERS: LoyaltyTierConfig[] = [
  { name: 'Bronze', percent: 5, minVisits: 0 },
  { name: 'Silver', percent: 10, minVisits: 2 },
  { name: 'Gold', percent: 15, minVisits: 4 },
  { name: 'Platinum', percent: 20, minVisits: 7 },
  { name: 'VIP Diamond', percent: 25, minVisits: 10 },
];

export type RepairPartKey =
  | 'display'
  | 'charging'
  | 'battery'
  | 'ic'
  | 'audio';

export interface RepairPartConfig {
  key: RepairPartKey;
  hindiTitle: string;
  englishTitle: string;
  detail: string;
  serviceTag: string;
  enabled: boolean;
}

export interface RepairBannerSettings {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  whatsappPhone: string;
  videoUrl: string;
  videoTitle: string;
  videoEnabled: boolean;
  parts: RepairPartConfig[];
}

export const DEFAULT_REPAIR_PARTS: RepairPartConfig[] = [
  {
    key: 'display',
    hindiTitle: 'डिस्प्ले कॉम्बो',
    englishTitle: 'Display Combo',
    detail: 'MEETO / BHAJWAD Original Folder',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
  {
    key: 'charging',
    hindiTitle: 'चार्जिंग पिन',
    englishTitle: 'Charging Pin / Jack',
    detail: 'Type-C & Micro USB Port',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
  {
    key: 'battery',
    hindiTitle: 'ओरिजिनल बैटरी',
    englishTitle: 'Original Battery',
    detail: 'High-Backup Li-ion Pack',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
  {
    key: 'ic',
    hindiTitle: 'IC रिपेयर',
    englishTitle: 'Motherboard IC Repair',
    detail: 'Chip-Level Micro Soldering',
    serviceTag: 'Same Day Expert Fix',
    enabled: true,
  },
  {
    key: 'audio',
    hindiTitle: 'स्पीकर, माइक व सॉफ्टवेयर',
    englishTitle: 'Speaker, Mic & Software',
    detail: 'Audio Module & Flashing',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
];

export const DEFAULT_REPAIR_BANNER_SETTINGS: RepairBannerSettings = {
  enabled: true,
  badgeText: '⚡ FAST & TRUSTED REPAIRING CENTER — RAVI MOBILE',
  title: '',
  subtitle: '',
  whatsappPhone: '7999697974',
  videoUrl: '',
  videoTitle: 'लाइव रिपेयरिंग वीडियो (9:16)',
  videoEnabled: true,
  parts: DEFAULT_REPAIR_PARTS,
};

export interface ServicePincodeRule {
  pincode: string;
  villageName?: string;
  district?: 'Shahdol' | 'Umaria';
  deliveryCharge: number;
  estimatedDeliveryTime: string;
  isActive?: boolean;
}

export interface StoreSettings {
  offerTickerText: string;
  offerTickerEnabled: boolean;
  offerScheduleStart?: string;
  offerScheduleEnd?: string;
  logoUrl: string; // '' means default RM / रवि गुप्ता SVG emblem
  heroBannerUrl?: string; // '' means default flagship hero image
  referralRewardType?: 'points' | 'wallet';
  referralRewardReferrer?: number;
  referralRewardFriend?: number;
  loyaltyTiers?: LoyaltyTierConfig[];
  repairBanner?: RepairBannerSettings;
  deliveryPincodes?: Array<string | ServicePincodeRule>;
  featuredProductsLimit?: number;
  storeCardDiscountPercent?: number;
}

export const DEFAULT_FEATURED_PRODUCTS_LIMIT = 12;
export const DEFAULT_STORE_CARD_DISCOUNT_PERCENT = 10;

export function normalizeFeaturedProductsLimit(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1) {
    return DEFAULT_FEATURED_PRODUCTS_LIMIT;
  }
  return Math.min(500, Math.max(1, Math.round(num)));
}

export function normalizeStoreCardDiscountPercent(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_STORE_CARD_DISCOUNT_PERCENT;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return DEFAULT_STORE_CARD_DISCOUNT_PERCENT;
  }
  return Math.min(50, Math.max(0, Math.round(num)));
}

export interface Product {
  id: string;
  title: string;
  category: MainCategory;
  subcategory: string;
  description: string;
  specs: string[];
  attributes?: Record<string, string>;
  mrp: number;
  price: number;
  discountPercent: number;
  qrDiscountPercent: number; // 5 to 25
  imageUrl: string;
  images?: string[];
  colors?: string[];
  inStock: boolean;
  isFeatured?: boolean;
  featuredPriority?: number;
  createdAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  customerId?: string;
  customerName: string;
  customerMobile?: string;
  rating: number; // 1 to 5
  comment: string;
  photos?: string[];
  verifiedBuyer?: boolean;
  createdAt: string;
}

export interface ProductRatingSummary {
  averageRating: number;
  totalCount: number;
  reviewCount: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export function getProductImages(
  product: Pick<Product, 'imageUrl' | 'images'>,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const push = (val?: string) => {
    const clean = typeof val === 'string' ? val.trim() : '';
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    result.push(clean);
  };
  if (Array.isArray(product.images)) {
    for (const img of product.images) {
      push(img);
    }
  }
  push(product.imageUrl);
  if (result.length === 0) {
    result.push('svg:generic');
  }
  return result.slice(0, 5);
}

export function toLightweightProduct(product: Product): Product {
  const rawCover = getProductImages(product)[0];
  const cover =
    rawCover.startsWith('data:image/') && rawCover.length > 180_000
      ? `/api/products/${encodeURIComponent(product.id)}/image`
      : rawCover;
  const { images: _droppedImages, ...rest } = product;
  return {
    ...rest,
    imageUrl: cover,
  };
}

export function getProductColors(
  product: Pick<Product, 'colors' | 'attributes'>,
): string[] {
  const seen = new Map<string, string>();
  const addColor = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  };
  if (Array.isArray(product.colors)) {
    for (const c of product.colors) {
      if (typeof c === 'string') addColor(c);
    }
  }
  if (seen.size === 0 && product.attributes?.color) {
    for (const part of product.attributes.color.split(/[,/|]+/)) {
      addColor(part);
    }
  }
  return Array.from(seen.values());
}

export function computeProductRatingSummary(
  reviews: ProductReview[],
): ProductRatingSummary {
  const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  if (reviews.length === 0) {
    return {
      averageRating: 0,
      totalCount: 0,
      reviewCount: 0,
      breakdown,
    };
  }
  let sum = 0;
  let reviewCount = 0;
  for (const r of reviews) {
    const star = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    breakdown[star] += 1;
    sum += star;
    if (r.comment && r.comment.trim().length > 0) {
      reviewCount += 1;
    }
  }
  return {
    averageRating: Math.round((sum / reviews.length) * 10) / 10,
    totalCount: reviews.length,
    reviewCount,
    breakdown,
  };
}

export interface ServicePincode {
  id: string;
  pincode: string;
  villageName: string;
  district: 'Shahdol' | 'Umaria';
  deliveryCharge: number;
  estimatedDeliveryTime?: string;
  isActive: boolean;
  createdAt: string;
}

export const DEFAULT_ESTIMATED_DELIVERY_TIME = 'Same Day / 2-4 Hours';

export const DEFAULT_DELIVERY_PINCODES: ServicePincode[] = [
  {
    id: 'default-484774',
    pincode: '484774',
    villageName: 'Jaisinghnagar',
    district: 'Shahdol',
    deliveryCharge: 0,
    estimatedDeliveryTime: 'Same Day / 2-4 Hours',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-484665',
    pincode: '484665',
    villageName: 'Beohari',
    district: 'Shahdol',
    deliveryCharge: 0,
    estimatedDeliveryTime: 'Same Day / 2-4 Hours',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'default-484771',
    pincode: '484771',
    villageName: 'Bansagar',
    district: 'Shahdol',
    deliveryCharge: 0,
    estimatedDeliveryTime: '1-2 Days',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_DELIVERY_PINCODE_CODES: string[] =
  DEFAULT_DELIVERY_PINCODES.map((p) => p.pincode);

export const DEFAULT_DELIVERY_PINCODE_RULES: ServicePincodeRule[] =
  DEFAULT_DELIVERY_PINCODES.map((p) => ({
    pincode: p.pincode,
    villageName: p.villageName,
    district: p.district,
    deliveryCharge: p.deliveryCharge,
    estimatedDeliveryTime:
      p.estimatedDeliveryTime || DEFAULT_ESTIMATED_DELIVERY_TIME,
    isActive: p.isActive,
  }));

export const DEFAULT_SETTINGS: StoreSettings = {
  offerTickerText:
    '🎉 Offer: QR Card se kharidari par payein 5% se 25% tak ki chhoot! | Pondi Kala & Beohari me Fast Delivery | 0% मोबाइल फाइनेंस सुविधा उपलब्ध है',
  offerTickerEnabled: true,
  logoUrl: '',
  deliveryPincodes: DEFAULT_DELIVERY_PINCODE_RULES.map((r) => ({ ...r })),
  featuredProductsLimit: DEFAULT_FEATURED_PRODUCTS_LIMIT,
  storeCardDiscountPercent: DEFAULT_STORE_CARD_DISCOUNT_PERCENT,
};

export function normalizePincode(value: unknown): string {
  return (value ?? '').toString().trim();
}

export function parseDeliveryPincodeEntries(
  rawEntries?: unknown[],
): ServicePincodeRule[] {
  const map = new Map<string, ServicePincodeRule>();
  if (!Array.isArray(rawEntries)) return [];

  for (const entry of rawEntries) {
    if (typeof entry === 'string' || typeof entry === 'number') {
      const clean = normalizePincode(entry);
      if (!/^\d{6}$/.test(clean)) continue;
      const preset = DEFAULT_DELIVERY_PINCODES.find(
        (d) => normalizePincode(d.pincode) === clean,
      );
      if (!map.has(clean)) {
        map.set(clean, {
          pincode: clean,
          villageName: preset?.villageName || 'Local Service Area',
          district: preset?.district || 'Shahdol',
          deliveryCharge: preset?.deliveryCharge ?? 0,
          estimatedDeliveryTime:
            preset?.estimatedDeliveryTime || DEFAULT_ESTIMATED_DELIVERY_TIME,
          isActive: true,
        });
      }
      continue;
    }

    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const clean = normalizePincode(obj.pincode ?? obj.pin ?? obj.code);
      if (!/^\d{6}$/.test(clean)) continue;
      const preset = DEFAULT_DELIVERY_PINCODES.find(
        (d) => normalizePincode(d.pincode) === clean,
      );
      const rawArea = String(
        obj.villageName ?? obj.areaName ?? obj.area_name ?? '',
      ).trim();
      const rawTime = String(
        obj.estimatedDeliveryTime ??
          obj.deliveryTime ??
          obj.estimatedTime ??
          '',
      ).trim();
      const rawCharge =
        obj.deliveryCharge !== undefined
          ? Number(obj.deliveryCharge)
          : obj.delivery_charge !== undefined
            ? Number(obj.delivery_charge)
            : preset?.deliveryCharge ?? 0;

      map.set(clean, {
        pincode: clean,
        villageName: rawArea || preset?.villageName || 'Local Service Area',
        district: obj.district === 'Umaria' ? 'Umaria' : preset?.district || 'Shahdol',
        deliveryCharge: Math.max(0, Math.round(Number.isFinite(rawCharge) ? rawCharge : 0)),
        estimatedDeliveryTime:
          rawTime ||
          preset?.estimatedDeliveryTime ||
          DEFAULT_ESTIMATED_DELIVERY_TIME,
        isActive: obj.isActive !== false && obj.is_active !== false,
      });
    }
  }

  return Array.from(map.values());
}

export function mergeDeliveryPincodeCodes(
  pincodes: ServicePincode[],
  settingsEntries?: unknown[],
): ServicePincodeRule[] {
  const byPin = new Map<string, ServicePincodeRule>();

  for (const def of DEFAULT_DELIVERY_PINCODES) {
    const clean = normalizePincode(def.pincode);
    byPin.set(clean, {
      pincode: clean,
      villageName: def.villageName,
      district: def.district,
      deliveryCharge: def.deliveryCharge,
      estimatedDeliveryTime:
        def.estimatedDeliveryTime || DEFAULT_ESTIMATED_DELIVERY_TIME,
      isActive: def.isActive,
    });
  }

  for (const parsed of parseDeliveryPincodeEntries(settingsEntries)) {
    byPin.set(parsed.pincode, parsed);
  }

  for (const p of pincodes) {
    const clean = normalizePincode(p.pincode);
    if (!/^\d{6}$/.test(clean)) continue;
    const prev = byPin.get(clean);
    byPin.set(clean, {
      pincode: clean,
      villageName:
        (p.villageName || '').trim() ||
        prev?.villageName ||
        'Local Service Area',
      district: p.district === 'Umaria' ? 'Umaria' : 'Shahdol',
      deliveryCharge: Math.max(0, Math.round(Number(p.deliveryCharge) || 0)),
      estimatedDeliveryTime:
        (p.estimatedDeliveryTime || '').trim() ||
        prev?.estimatedDeliveryTime ||
        DEFAULT_ESTIMATED_DELIVERY_TIME,
      isActive: p.isActive !== false,
    });
  }

  return Array.from(byPin.values()).sort((a, b) =>
    a.pincode.localeCompare(b.pincode),
  );
}

export function mergeWithDefaultServicePincodes(
  pincodes: ServicePincode[],
  settingsEntries?: unknown[],
): ServicePincode[] {
  const settingsRules = new Map<string, ServicePincodeRule>();
  for (const rule of parseDeliveryPincodeEntries(settingsEntries)) {
    settingsRules.set(rule.pincode, rule);
  }

  const defaultMap = new Map<string, ServicePincode>();
  for (const def of DEFAULT_DELIVERY_PINCODES) {
    defaultMap.set(normalizePincode(def.pincode), def);
  }

  const byPin = new Map<string, ServicePincode>();
  for (const p of pincodes) {
    const clean = normalizePincode(p.pincode);
    if (!clean) continue;
    const rule = settingsRules.get(clean);
    const def = defaultMap.get(clean);
    const cleanArea = (p.villageName || '').trim();
    const resolvedArea =
      !cleanArea || cleanArea === 'Pondi Kala & Beohari'
        ? rule?.villageName || def?.villageName || 'Local Service Area'
        : cleanArea;

    byPin.set(clean, {
      ...p,
      pincode: clean,
      villageName: resolvedArea,
      estimatedDeliveryTime:
        (p.estimatedDeliveryTime || '').trim() ||
        rule?.estimatedDeliveryTime ||
        def?.estimatedDeliveryTime ||
        DEFAULT_ESTIMATED_DELIVERY_TIME,
    });
  }

  for (const def of DEFAULT_DELIVERY_PINCODES) {
    const clean = normalizePincode(def.pincode);
    if (!byPin.has(clean)) {
      const rule = settingsRules.get(clean);
      byPin.set(clean, {
        ...def,
        villageName: rule?.villageName || def.villageName,
        deliveryCharge: rule?.deliveryCharge ?? def.deliveryCharge,
        estimatedDeliveryTime:
          rule?.estimatedDeliveryTime || def.estimatedDeliveryTime,
        isActive: rule?.isActive ?? def.isActive,
      });
    }
  }

  for (const [clean, rule] of settingsRules.entries()) {
    if (!byPin.has(clean)) {
      byPin.set(clean, {
        id: `settings-${clean}`,
        pincode: clean,
        villageName: rule.villageName || 'Local Service Area',
        district: rule.district || 'Shahdol',
        deliveryCharge: rule.deliveryCharge,
        estimatedDeliveryTime:
          rule.estimatedDeliveryTime || DEFAULT_ESTIMATED_DELIVERY_TIME,
        isActive: rule.isActive !== false,
        createdAt: '2026-01-01T00:00:00.000Z',
      });
    }
  }

  return Array.from(byPin.values()).sort((a, b) =>
    a.pincode.localeCompare(b.pincode),
  );
}

export function findServiceablePincode(
  pinInput: unknown,
  pincodes: ServicePincode[],
  settingsDeliveryPincodes?: unknown[],
): ServicePincode | null {
  const normalizedPin = normalizePincode(pinInput);
  if (!/^\d{6}$/.test(normalizedPin)) return null;

  const settingsRules = parseDeliveryPincodeEntries(settingsDeliveryPincodes);
  const matchedRule = settingsRules.find(
    (r) => normalizePincode(r.pincode) === normalizedPin,
  );
  const preset = DEFAULT_DELIVERY_PINCODES.find(
    (d) => normalizePincode(d.pincode) === normalizedPin,
  );

  const exactRecord = pincodes.find(
    (p) => normalizePincode(p.pincode) === normalizedPin,
  );
  if (exactRecord) {
    if (!exactRecord.isActive) return null;
    const rawArea = (exactRecord.villageName || '').trim();
    const resolvedArea =
      !rawArea || rawArea === 'Pondi Kala & Beohari'
        ? matchedRule?.villageName || preset?.villageName || 'Local Service Area'
        : rawArea;
    return {
      ...exactRecord,
      pincode: normalizedPin,
      villageName: resolvedArea,
      estimatedDeliveryTime:
        (exactRecord.estimatedDeliveryTime || '').trim() ||
        matchedRule?.estimatedDeliveryTime ||
        preset?.estimatedDeliveryTime ||
        DEFAULT_ESTIMATED_DELIVERY_TIME,
    };
  }

  if (matchedRule) {
    if (matchedRule.isActive === false) return null;
    return {
      id: `merged-${normalizedPin}`,
      pincode: normalizedPin,
      villageName:
        matchedRule.villageName || preset?.villageName || 'Local Service Area',
      district: matchedRule.district || preset?.district || 'Shahdol',
      deliveryCharge: matchedRule.deliveryCharge,
      estimatedDeliveryTime:
        matchedRule.estimatedDeliveryTime ||
        preset?.estimatedDeliveryTime ||
        DEFAULT_ESTIMATED_DELIVERY_TIME,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
  }

  if (preset) {
    return { ...preset };
  }

  return null;
}

export function formatDeliveryAvailableMessage(pin: ServicePincode): string {
  const code = normalizePincode(pin.pincode);
  const rawArea = (pin.villageName || '').trim();
  const showArea =
    rawArea && rawArea !== 'Local Service Area' ? ` (${rawArea})` : '';
  const chargeText =
    pin.deliveryCharge === 0
      ? 'FREE Delivery'
      : `Delivery Charge: ₹${pin.deliveryCharge}`;
  const timeText =
    (pin.estimatedDeliveryTime || '').trim() || DEFAULT_ESTIMATED_DELIVERY_TIME;
  return `Delivery Available at PIN ${code}${showArea} · ${chargeText} · ${timeText}`;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  username?: string;
  address?: string;
  qrId: string; // e.g. RME-1001
  referralCode: string; // e.g. RAVI-1001
  referredBy?: string;
  points: number;
  walletBalance: number;
  tierPercent: number; // 5 to 25
  visitsCount: number;
  totalSavings: number;
  isActive: boolean;
  createdAt: string;
}

export interface OfflineSale {
  id: string;
  customerId: string;
  qrId: string;
  customerName: string;
  originalAmount: number;
  discountPercent: number;
  discountAmount: number;
  finalPayable: number;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  qrDiscountPercent: number;
  imageUrl: string;
  selectedColor?: string;
}

export interface OrderFraudAnalysis {
  riskLevel: 'Safe' | 'High Risk Alert';
  score: number; // 0 to 100
  reasons: string[];
  aiReviewed?: boolean;
  evaluatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId?: string;
  customerName: string;
  mobile: string;
  address: string;
  pincode: string;
  villageName: string;
  items: OrderItem[];
  subtotal: number;
  qrCodeUsed?: string;
  qrDiscountAmount: number;
  pointsRedeemed: number;
  walletRedeemed?: number;
  extraDiscount?: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  fraudAnalysis?: OrderFraudAnalysis;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryTaxonomy {
  category: MainCategory;
  subcategories: string[];
}

export const DEFAULT_CATEGORY_TAXONOMY: CategoryTaxonomy[] = [
  {
    category: 'Mobiles',
    subcategories: ['Keypad', 'Android'],
  },
  {
    category: 'Accessories',
    subcategories: [
      'Bluetooth',
      'Power Bank',
      'Mobile Battery',
      'Headphone',
      'Home Theatre',
      'Back Cover & Flip Cover',
    ],
  },
  {
    category: 'Fashion',
    subcategories: [
      'Watch (घड़ी)',
      'Chashma (चश्मा)',
      'Belt (बेल्ट)',
      'Topi (टोपी)',
      'Purse (पर्स)',
    ],
  },
  {
    category: 'Electronics & Solar',
    subcategories: [
      'LED Bulb',
      'Tubelight',
      'Jhatka Machine',
      'Inverter/Solar Battery',
      'Solar Panel',
      'Fan (पंखा)',
      'Cooler (कूलर)',
      'Electrical Wires (बिजली तार)',
    ],
  },
  {
    category: 'Kids & Toys',
    subcategories: [
      'Remote Control Toys',
      'Teddy & Soft Toys',
      'Educational Games',
      'Kids Watches & Cycles',
      'Kids Gadgets & Gifts',
    ],
  },
];

export const ORDER_STATUS_STEPS: OrderStatus[] = [
  'Order Placed',
  'Packed',
  'Out for Delivery',
  'Delivered',
];

export interface LoyaltyTierInfo {
  name: string;
  percent: number;
  minVisits: number;
  nextVisits: number | null;
  nextPercent: number | null;
}

export function getLoyaltyTierInfo(
  visitsCount: number,
  customTiers?: LoyaltyTierConfig[],
): LoyaltyTierInfo {
  const tiers = (
    customTiers && customTiers.length > 0 ? customTiers : DEFAULT_LOYALTY_TIERS
  )
    .slice()
    .sort((a, b) => a.minVisits - b.minVisits);

  let currentIndex = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (visitsCount >= tiers[i].minVisits) {
      currentIndex = i;
    }
  }
  const current = tiers[currentIndex];
  const next = tiers[currentIndex + 1] || null;
  return {
    name: current.name,
    percent: current.percent,
    minVisits: current.minVisits,
    nextVisits: next ? next.minVisits : null,
    nextPercent: next ? next.percent : null,
  };
}

export function getCategoryAttributeFields(
  category: MainCategory,
): { key: string; label: string; placeholder: string }[] {
  if (category === 'Mobiles') {
    return [
      {
        key: 'ramStorage',
        label: 'RAM / Storage',
        placeholder: 'e.g. 8GB / 128GB',
      },
      { key: 'color', label: 'Color', placeholder: 'e.g. Royal Blue' },
      { key: 'battery', label: 'Battery', placeholder: 'e.g. 5000mAh' },
      {
        key: 'warranty',
        label: 'Warranty',
        placeholder: 'e.g. 1 Year Brand Warranty',
      },
    ];
  }
  if (category === 'Fashion') {
    return [
      {
        key: 'size',
        label: 'Size',
        placeholder: 'e.g. Free Size / 42mm',
      },
      { key: 'color', label: 'Color', placeholder: 'e.g. Classic Black' },
      {
        key: 'material',
        label: 'Material',
        placeholder: 'e.g. Stainless Steel / Leather',
      },
    ];
  }
  if (category === 'Kids & Toys') {
    return [
      {
        key: 'ageGroup',
        label: 'Age Group',
        placeholder: 'e.g. 3+ Years / 5-10 Years',
      },
      {
        key: 'material',
        label: 'Material',
        placeholder: 'e.g. ABS Plastic / Soft Plush',
      },
      {
        key: 'battery',
        label: 'Battery / Power',
        placeholder: 'e.g. Rechargeable USB / AA Cells',
      },
      { key: 'color', label: 'Color', placeholder: 'e.g. Multicolor / Red & Blue' },
    ];
  }
  return [
    {
      key: 'wattageCapacity',
      label: 'Wattage / Capacity',
      placeholder: 'e.g. 20000mAh / 20W / 80W RMS',
    },
    {
      key: 'compatibility',
      label: 'Compatibility',
      placeholder: 'e.g. Universal Type-C / 12V Solar',
    },
    { key: 'color', label: 'Color', placeholder: 'e.g. Matte Black' },
    {
      key: 'warranty',
      label: 'Warranty',
      placeholder: 'e.g. 6 Months Store Warranty',
    },
  ];
}
