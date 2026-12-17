import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_DELIVERY_PINCODE_RULES,
  DEFAULT_ESTIMATED_DELIVERY_TIME,
  DEFAULT_LOYALTY_TIERS,
  DEFAULT_REPAIR_BANNER_SETTINGS,
  DEFAULT_REPAIR_PARTS,
  mergeDeliveryPincodeCodes,
  mergeWithDefaultServicePincodes,
  normalizeFeaturedProductsLimit,
  normalizePincode,
  normalizeStoreCardDiscountPercent,
  type CategoryTaxonomy,
  type Customer,
  type OfflineSale,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type ProductReview,
  type ServicePincode,
  type StoreSettings,
} from '../types.ts';
import { sanitizeCategory } from './supabase-mappers.ts';

export interface StoreBackupSnapshot {
  backupVersion: 1;
  storeName: string;
  exportedAt: string;
  counts: {
    products: number;
    orders: number;
    customers: number;
    product_reviews: number;
    service_pincodes: number;
    banners: number;
  };
  store_settings: StoreSettings;
  banners: {
    heroBannerUrl: string;
    offerTickerText: string;
    offerTickerEnabled: boolean;
    offerScheduleStart: string;
    offerScheduleEnd: string;
    repairBanner: StoreSettings['repairBanner'];
  };
  cards: Customer[];
  customers: Customer[];
  products: Product[];
  orders: Order[];
  product_reviews: ProductReview[];
  service_pincodes: ServicePincode[];
  categoryTaxonomy: CategoryTaxonomy[];
  offlineSales: OfflineSale[];
  nextCustomerNumber: number;
  nextOrderNumber: number;
}

export interface NormalizedBackupRestore {
  hasSettings: boolean;
  hasProducts: boolean;
  hasOrders: boolean;
  hasCustomers: boolean;
  hasReviews: boolean;
  hasPincodes: boolean;
  settings?: StoreSettings;
  categoryTaxonomy?: CategoryTaxonomy[];
  products: Product[];
  orders: Order[];
  customers: Customer[];
  reviews: ProductReview[];
  pincodes: ServicePincode[];
  offlineSales?: OfflineSale[];
  nextCustomerNumber?: number;
  nextOrderNumber?: number;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ensureUuid(rawId: unknown, idMap?: Map<string, string>): string {
  const str = typeof rawId === 'string' ? rawId.trim() : '';
  if (UUID_REGEX.test(str)) return str;
  if (str && idMap) {
    const existing = idMap.get(str);
    if (existing) return existing;
    const created = crypto.randomUUID();
    idMap.set(str, created);
    return created;
  }
  return crypto.randomUUID();
}

export function buildBackupSnapshot(input: {
  settings: StoreSettings;
  categoryTaxonomy: CategoryTaxonomy[];
  products: Product[];
  pincodes: ServicePincode[];
  customers: Customer[];
  orders: Order[];
  reviews: ProductReview[];
  offlineSales: OfflineSale[];
  nextCustomerNumber: number;
  nextOrderNumber: number;
}): StoreBackupSnapshot {
  const cleanCustomers: Customer[] = input.customers.map((c) => ({
    id: c.id,
    name: c.name,
    mobile: c.mobile,
    ...(c.username ? { username: c.username } : {}),
    ...(c.address ? { address: c.address } : {}),
    qrId: c.qrId,
    referralCode: c.referralCode,
    ...(c.referredBy ? { referredBy: c.referredBy } : {}),
    points: c.points,
    walletBalance: c.walletBalance,
    tierPercent: c.tierPercent,
    visitsCount: c.visitsCount,
    totalSavings: c.totalSavings,
    isActive: c.isActive,
    createdAt: c.createdAt,
  }));

  const repairBanner = input.settings.repairBanner ?? {
    ...DEFAULT_REPAIR_BANNER_SETTINGS,
    parts: DEFAULT_REPAIR_PARTS.map((p) => ({ ...p })),
  };

  let bannerCount = 0;
  if (input.settings.heroBannerUrl) bannerCount += 1;
  if (input.settings.offerTickerEnabled && input.settings.offerTickerText) {
    bannerCount += 1;
  }
  if (repairBanner.enabled) bannerCount += 1;

  return {
    backupVersion: 1,
    storeName: 'Ravi Mobile & Electronic',
    exportedAt: new Date().toISOString(),
    counts: {
      products: input.products.length,
      orders: input.orders.length,
      customers: cleanCustomers.length,
      product_reviews: input.reviews.length,
      service_pincodes: input.pincodes.length,
      banners: bannerCount,
    },
    store_settings: input.settings,
    banners: {
      heroBannerUrl: input.settings.heroBannerUrl || '',
      offerTickerText: input.settings.offerTickerText || '',
      offerTickerEnabled: Boolean(input.settings.offerTickerEnabled),
      offerScheduleStart: input.settings.offerScheduleStart || '',
      offerScheduleEnd: input.settings.offerScheduleEnd || '',
      repairBanner,
    },
    cards: cleanCustomers,
    customers: cleanCustomers,
    products: input.products,
    orders: input.orders,
    product_reviews: input.reviews,
    service_pincodes: input.pincodes,
    categoryTaxonomy: input.categoryTaxonomy,
    offlineSales: input.offlineSales,
    nextCustomerNumber: input.nextCustomerNumber,
    nextOrderNumber: input.nextOrderNumber,
  };
}

const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'Order Placed',
  'Packed',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
]);

export function validateAndNormalizeBackupPayload(
  raw: unknown,
): NormalizedBackupRestore {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid backup JSON file: expected a JSON object.');
  }
  const obj = raw as Record<string, unknown>;

  const rawSettings =
    obj.store_settings &&
    typeof obj.store_settings === 'object' &&
    !Array.isArray(obj.store_settings)
      ? (obj.store_settings as Record<string, unknown>)
      : obj.settings &&
          typeof obj.settings === 'object' &&
          !Array.isArray(obj.settings)
        ? (obj.settings as Record<string, unknown>)
        : undefined;

  const rawBanners =
    obj.banners && typeof obj.banners === 'object' && !Array.isArray(obj.banners)
      ? (obj.banners as Record<string, unknown>)
      : undefined;

  const hasProducts = Array.isArray(obj.products);
  const hasOrders = Array.isArray(obj.orders);
  const rawCustomersArr = Array.isArray(obj.customers)
    ? obj.customers
    : Array.isArray(obj.cards)
      ? obj.cards
      : undefined;
  const hasCustomers = Array.isArray(rawCustomersArr);
  const rawReviewsArr = Array.isArray(obj.product_reviews)
    ? obj.product_reviews
    : Array.isArray(obj.reviews)
      ? obj.reviews
      : undefined;
  const hasReviews = Array.isArray(rawReviewsArr);
  const rawPincodesArr = Array.isArray(obj.service_pincodes)
    ? obj.service_pincodes
    : Array.isArray(obj.pincodes)
      ? obj.pincodes
      : undefined;
  const hasPincodes = Array.isArray(rawPincodesArr);
  const hasSettings = Boolean(rawSettings || rawBanners);

  if (
    !hasProducts &&
    !hasOrders &&
    !hasCustomers &&
    !hasReviews &&
    !hasPincodes &&
    !hasSettings
  ) {
    throw new Error(
      'This JSON file does not contain valid Ravi Mobile & Electronic backup sections.',
    );
  }

  const productIdMap = new Map<string, string>();
  const customerIdMap = new Map<string, string>();

  const products: Product[] = hasProducts
    ? (obj.products as unknown[])
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object'),
        )
        .map((p) => {
          const oldId = typeof p.id === 'string' ? p.id.trim() : '';
          const id = ensureUuid(oldId, productIdMap);
          const mrp = Math.max(1, Math.round(Number(p.mrp) || 100));
          const price = Math.max(1, Math.round(Number(p.price) || mrp));
          const discountPercent = Math.max(
            0,
            Math.min(90, Math.round(((mrp - price) / mrp) * 100)),
          );
          const specs = Array.isArray(p.specs)
            ? p.specs.map((s) => String(s).trim()).filter(Boolean)
            : [];
          const imagesRaw = Array.isArray(p.images)
            ? p.images.map((u) => String(u).trim()).filter(Boolean)
            : [];
          const cover =
            typeof p.imageUrl === 'string' && p.imageUrl.trim()
              ? p.imageUrl.trim()
              : imagesRaw[0] || 'svg:generic';
          const mergedImages = Array.from(
            new Set([cover, ...imagesRaw].filter(Boolean)),
          ).slice(0, 5);
          const colors = Array.isArray(p.colors)
            ? Array.from(
                new Set(p.colors.map((c) => String(c).trim()).filter(Boolean)),
              )
            : [];
          const attributes =
            p.attributes &&
            typeof p.attributes === 'object' &&
            !Array.isArray(p.attributes)
              ? Object.fromEntries(
                  Object.entries(p.attributes as Record<string, unknown>)
                    .filter(([, v]) => typeof v === 'string' && v.trim())
                    .map(([k, v]) => [k, String(v).trim()]),
                )
              : undefined;

          return {
            id,
            title: String(p.title || 'Store Product').trim() || 'Store Product',
            category: sanitizeCategory(String(p.category || 'Accessories')),
            subcategory: String(p.subcategory || 'General').trim() || 'General',
            description: String(p.description || ''),
            specs,
            ...(attributes && Object.keys(attributes).length > 0
              ? { attributes }
              : {}),
            mrp,
            price,
            discountPercent,
            qrDiscountPercent: Math.min(
              25,
              Math.max(5, Math.round(Number(p.qrDiscountPercent) || 10)),
            ),
            imageUrl: mergedImages[0] || 'svg:generic',
            ...(mergedImages.length > 0 ? { images: mergedImages } : {}),
            ...(colors.length > 0 ? { colors } : {}),
            inStock: p.inStock !== false,
            isFeatured: Boolean(p.isFeatured),
            featuredPriority:
              typeof p.featuredPriority === 'number'
                ? p.featuredPriority
                : Boolean(p.isFeatured)
                  ? 1
                  : 10,
            createdAt:
              typeof p.createdAt === 'string' && p.createdAt
                ? p.createdAt
                : new Date().toISOString(),
          };
        })
    : [];

  const customers: Customer[] = hasCustomers
    ? (rawCustomersArr as unknown[])
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object'),
        )
        .map((c) => {
          const oldId = typeof c.id === 'string' ? c.id.trim() : '';
          const id = ensureUuid(oldId, customerIdMap);
          const mobile = String(c.mobile || '').replace(/\D/g, '').slice(-10);
          return {
            id,
            name: String(c.name || 'Customer').trim() || 'Customer',
            mobile: mobile || String(c.mobile || '0000000000'),
            ...(typeof c.username === 'string' && c.username.trim()
              ? { username: c.username.trim().toLowerCase() }
              : {}),
            ...(typeof c.address === 'string' && c.address.trim()
              ? { address: c.address.trim() }
              : {}),
            qrId:
              String(c.qrId || '').trim() ||
              `RME-${Math.floor(1000 + Math.random() * 9000)}`,
            referralCode:
              String(c.referralCode || '').trim() ||
              `RAVI${Math.floor(1000 + Math.random() * 9000)}`,
            ...(typeof c.referredBy === 'string' && c.referredBy.trim()
              ? { referredBy: c.referredBy.trim() }
              : {}),
            points: Math.max(0, Math.round(Number(c.points) || 0)),
            walletBalance: Math.max(
              0,
              Math.round(Number(c.walletBalance) || 0),
            ),
            tierPercent: Math.min(
              25,
              Math.max(5, Math.round(Number(c.tierPercent) || 5)),
            ),
            visitsCount: Math.max(0, Math.round(Number(c.visitsCount) || 0)),
            totalSavings: Math.max(0, Math.round(Number(c.totalSavings) || 0)),
            isActive: c.isActive !== false,
            createdAt:
              typeof c.createdAt === 'string' && c.createdAt
                ? c.createdAt
                : new Date().toISOString(),
          };
        })
    : [];

  const orders: Order[] = hasOrders
    ? (obj.orders as unknown[])
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object'),
        )
        .map((o, idx) => {
          const id = ensureUuid(o.id);
          const rawCustomerId =
            typeof o.customerId === 'string' ? o.customerId.trim() : '';
          const mappedCustomerId = rawCustomerId
            ? UUID_REGEX.test(rawCustomerId)
              ? rawCustomerId
              : customerIdMap.get(rawCustomerId) || rawCustomerId
            : undefined;
          const items = Array.isArray(o.items)
            ? (o.items as unknown[])
                .filter((it): it is Record<string, unknown> =>
                  Boolean(it && typeof it === 'object'),
                )
                .map((it) => {
                  const rawProdId = String(it.productId || 'custom');
                  const mappedProdId =
                    productIdMap.get(rawProdId) || rawProdId;
                  return {
                    productId: mappedProdId,
                    title: String(it.title || 'Store Item').trim() || 'Store Item',
                    price: Math.max(0, Math.round(Number(it.price) || 0)),
                    quantity: Math.max(
                      1,
                      Math.round(Number(it.quantity) || 1),
                    ),
                    qrDiscountPercent: Math.min(
                      25,
                      Math.max(
                        0,
                        Math.round(Number(it.qrDiscountPercent) || 0),
                      ),
                    ),
                    ...(typeof it.selectedColor === 'string' &&
                    it.selectedColor.trim()
                      ? { selectedColor: it.selectedColor.trim() }
                      : {}),
                    imageUrl: String(it.imageUrl || 'svg:generic'),
                  };
                })
            : [];
          const rawStatus = String(o.status || 'Order Placed') as OrderStatus;
          const status: OrderStatus = VALID_ORDER_STATUSES.has(rawStatus)
            ? rawStatus
            : 'Order Placed';
          const createdAt =
            typeof o.createdAt === 'string' && o.createdAt
              ? o.createdAt
              : new Date().toISOString();
          return {
            id,
            orderNumber:
              String(o.orderNumber || '').trim() || `RME-${2401 + idx}`,
            ...(mappedCustomerId ? { customerId: mappedCustomerId } : {}),
            customerName: String(o.customerName || 'Customer').trim() || 'Customer',
            mobile: String(o.mobile || ''),
            address: String(o.address || ''),
            pincode: normalizePincode(o.pincode) || '484774',
            villageName: String(o.villageName || 'Pondi Kala / Beohari'),
            items,
            subtotal: Math.max(0, Math.round(Number(o.subtotal) || 0)),
            ...(typeof o.qrCodeUsed === 'string' && o.qrCodeUsed.trim()
              ? { qrCodeUsed: o.qrCodeUsed.trim() }
              : {}),
            qrDiscountAmount: Math.max(
              0,
              Math.round(Number(o.qrDiscountAmount) || 0),
            ),
            pointsRedeemed: Math.max(
              0,
              Math.round(Number(o.pointsRedeemed) || 0),
            ),
            walletRedeemed: Math.max(
              0,
              Math.round(Number(o.walletRedeemed) || 0),
            ),
            extraDiscount: Math.max(
              0,
              Math.round(Number(o.extraDiscount) || 0),
            ),
            deliveryCharge: Math.max(
              0,
              Math.round(Number(o.deliveryCharge) || 0),
            ),
            totalAmount: Math.max(0, Math.round(Number(o.totalAmount) || 0)),
            paymentMethod: (o.paymentMethod === 'UPI'
              ? 'UPI'
              : 'COD') as PaymentMethod,
            status,
            ...(o.fraudAnalysis && typeof o.fraudAnalysis === 'object'
              ? { fraudAnalysis: o.fraudAnalysis as Order['fraudAnalysis'] }
              : {}),
            createdAt,
            updatedAt:
              typeof o.updatedAt === 'string' && o.updatedAt
                ? o.updatedAt
                : createdAt,
          };
        })
    : [];

  const reviews: ProductReview[] = hasReviews
    ? (rawReviewsArr as unknown[])
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object'),
        )
        .map((r) => {
          const rawProdId = String(r.productId || '').trim();
          const mappedProdId = productIdMap.get(rawProdId) || rawProdId;
          const rawCustId =
            typeof r.customerId === 'string' ? r.customerId.trim() : '';
          const mappedCustId = rawCustId
            ? customerIdMap.get(rawCustId) || rawCustId
            : undefined;
          const photos = Array.isArray(r.photos)
            ? r.photos
                .map((p) => String(p).trim())
                .filter((p) => p.startsWith('data:image/') || p.startsWith('http') || p.startsWith('/uploads/'))
                .slice(0, 3)
            : [];
          return {
            id: ensureUuid(r.id),
            productId: mappedProdId,
            ...(mappedCustId ? { customerId: mappedCustId } : {}),
            customerName:
              String(r.customerName || 'Verified Customer').trim() ||
              'Verified Customer',
            ...(typeof r.customerMobile === 'string' && r.customerMobile.trim()
              ? { customerMobile: r.customerMobile.trim() }
              : {}),
            rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))),
            comment: String(r.comment || '').trim() || 'Great product!',
            ...(photos.length > 0 ? { photos } : {}),
            verifiedBuyer: Boolean(r.verifiedBuyer),
            createdAt:
              typeof r.createdAt === 'string' && r.createdAt
                ? r.createdAt
                : new Date().toISOString(),
          };
        })
        .filter((r) => r.productId.length > 0)
    : [];

  const pincodes: ServicePincode[] = hasPincodes
    ? (rawPincodesArr as unknown[])
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object'),
        )
        .map((pin) => ({
          id: ensureUuid(pin.id),
          pincode: normalizePincode(pin.pincode),
          villageName:
            String(pin.villageName || 'Local Service Area').trim() ||
            'Local Service Area',
          district: (pin.district === 'Umaria' ? 'Umaria' : 'Shahdol') as
            | 'Shahdol'
            | 'Umaria',
          deliveryCharge: Math.max(
            0,
            Math.round(Number(pin.deliveryCharge) || 0),
          ),
          estimatedDeliveryTime:
            String(
              pin.estimatedDeliveryTime || DEFAULT_ESTIMATED_DELIVERY_TIME,
            ).trim() || DEFAULT_ESTIMATED_DELIVERY_TIME,
          isActive: pin.isActive !== false,
          createdAt:
            typeof pin.createdAt === 'string' && pin.createdAt
              ? pin.createdAt
              : new Date().toISOString(),
        }))
        .filter((pin) => /^\d{6}$/.test(pin.pincode))
    : [];

  let settings: StoreSettings | undefined;
  if (hasSettings) {
    const mergedRaw = {
      ...(rawSettings ?? {}),
      ...(rawBanners ?? {}),
    } as Record<string, unknown>;
    const repairBannerObj =
      mergedRaw.repairBanner &&
      typeof mergedRaw.repairBanner === 'object' &&
      !Array.isArray(mergedRaw.repairBanner)
        ? (mergedRaw.repairBanner as StoreSettings['repairBanner'])
        : undefined;
    const rawDeliveryPins = Array.isArray(mergedRaw.deliveryPincodes)
      ? (mergedRaw.deliveryPincodes as StoreSettings['deliveryPincodes'])
      : DEFAULT_DELIVERY_PINCODE_RULES.map((r) => ({ ...r }));

    const mergedPincodes = mergeWithDefaultServicePincodes(
      pincodes,
      rawDeliveryPins,
    );
    const syncedDeliveryRules = mergeDeliveryPincodeCodes(
      mergedPincodes,
      rawDeliveryPins,
    );

    settings = {
      offerTickerText:
        typeof mergedRaw.offerTickerText === 'string'
          ? mergedRaw.offerTickerText
          : '🎉 Offer: QR Card se kharidari par payein 5% se 25% tak ki chhoot!',
      offerTickerEnabled:
        typeof mergedRaw.offerTickerEnabled === 'boolean'
          ? mergedRaw.offerTickerEnabled
          : true,
      offerScheduleStart:
        typeof mergedRaw.offerScheduleStart === 'string'
          ? mergedRaw.offerScheduleStart
          : '',
      offerScheduleEnd:
        typeof mergedRaw.offerScheduleEnd === 'string'
          ? mergedRaw.offerScheduleEnd
          : '',
      logoUrl:
        typeof mergedRaw.logoUrl === 'string' ? mergedRaw.logoUrl : '',
      heroBannerUrl:
        typeof mergedRaw.heroBannerUrl === 'string'
          ? mergedRaw.heroBannerUrl
          : '',
      referralRewardType:
        mergedRaw.referralRewardType === 'wallet' ? 'wallet' : 'points',
      referralRewardReferrer:
        typeof mergedRaw.referralRewardReferrer === 'number'
          ? Math.max(0, Math.round(mergedRaw.referralRewardReferrer))
          : 100,
      referralRewardFriend:
        typeof mergedRaw.referralRewardFriend === 'number'
          ? Math.max(0, Math.round(mergedRaw.referralRewardFriend))
          : 50,
      loyaltyTiers:
        Array.isArray(mergedRaw.loyaltyTiers) &&
        mergedRaw.loyaltyTiers.length > 0
          ? (mergedRaw.loyaltyTiers as StoreSettings['loyaltyTiers'])
          : DEFAULT_LOYALTY_TIERS.map((t) => ({ ...t })),
      repairBanner: repairBannerObj ?? {
        ...DEFAULT_REPAIR_BANNER_SETTINGS,
        parts: DEFAULT_REPAIR_PARTS.map((p) => ({ ...p })),
      },
      deliveryPincodes: syncedDeliveryRules,
      featuredProductsLimit: normalizeFeaturedProductsLimit(
        mergedRaw.featuredProductsLimit,
      ),
      storeCardDiscountPercent: normalizeStoreCardDiscountPercent(
        mergedRaw.storeCardDiscountPercent,
      ),
    };
  }

  let categoryTaxonomy: CategoryTaxonomy[] | undefined;
  if (Array.isArray(obj.categoryTaxonomy)) {
    const incoming = obj.categoryTaxonomy as Array<{
      category?: string;
      subcategories?: unknown[];
    }>;
    categoryTaxonomy = DEFAULT_CATEGORY_TAXONOMY.map((defCat) => {
      const match = incoming.find((c) => c?.category === defCat.category);
      if (!match || !Array.isArray(match.subcategories)) {
        return {
          category: defCat.category,
          subcategories: [...defCat.subcategories],
        };
      }
      const subs = new Set<string>(defCat.subcategories);
      for (const s of match.subcategories) {
        if (typeof s === 'string' && s.trim()) subs.add(s.trim());
      }
      return { category: defCat.category, subcategories: Array.from(subs) };
    });
  }

  const offlineSales = Array.isArray(obj.offlineSales)
    ? (obj.offlineSales as OfflineSale[])
    : undefined;

  return {
    hasSettings,
    hasProducts,
    hasOrders,
    hasCustomers,
    hasReviews,
    hasPincodes,
    settings,
    categoryTaxonomy,
    products,
    orders,
    customers,
    reviews,
    pincodes,
    offlineSales,
    nextCustomerNumber:
      typeof obj.nextCustomerNumber === 'number'
        ? Math.max(1001, Math.round(obj.nextCustomerNumber))
        : undefined,
    nextOrderNumber:
      typeof obj.nextOrderNumber === 'number'
        ? Math.max(2401, Math.round(obj.nextOrderNumber))
        : undefined,
  };
}
