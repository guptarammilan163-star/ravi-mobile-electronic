import {
  toLightweightProduct,
  type CategoryTaxonomy,
  type Order,
  type Product,
  type ProductRatingSummary,
  type ServicePincode,
  type StoreSettings,
} from '../types.ts';

const STOREFRONT_CACHE_KEY = 'rme_storefront_cache_v1';
const ORDERS_CACHE_KEY = 'rme_orders_cache_v1';

export interface StorefrontCacheSnapshot {
  settings: StoreSettings;
  categoryTaxonomy: CategoryTaxonomy[];
  products: Product[];
  reviewSummaries: Record<string, ProductRatingSummary>;
  pincodes: ServicePincode[];
  deliveryPincodes?: StoreSettings['deliveryPincodes'];
  updatedAt: number;
}

export function readStorefrontCache(): StorefrontCacheSnapshot | null {
  try {
    const raw = localStorage.getItem(STOREFRONT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StorefrontCacheSnapshot>;
    if (!parsed || !Array.isArray(parsed.products) || !parsed.settings) {
      return null;
    }
    return {
      settings: parsed.settings,
      categoryTaxonomy: Array.isArray(parsed.categoryTaxonomy)
        ? parsed.categoryTaxonomy
        : [],
      products: parsed.products,
      reviewSummaries:
        parsed.reviewSummaries && typeof parsed.reviewSummaries === 'object'
          ? parsed.reviewSummaries
          : {},
      pincodes: Array.isArray(parsed.pincodes) ? parsed.pincodes : [],
      deliveryPincodes: parsed.deliveryPincodes,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

export function writeStorefrontCache(
  snapshot: Omit<StorefrontCacheSnapshot, 'updatedAt'>,
): void {
  const lightweightProducts = snapshot.products.map(toLightweightProduct);
  const fullPayload: StorefrontCacheSnapshot = {
    ...snapshot,
    products: lightweightProducts,
    updatedAt: Date.now(),
  };

  try {
    localStorage.setItem(STOREFRONT_CACHE_KEY, JSON.stringify(fullPayload));
    return;
  } catch {
    // Quota tight: try stripping very large inline data URLs beyond 160KB so metadata & fast products still cache
  }

  try {
    const compactProducts = lightweightProducts.slice(0, 80).map((p) => ({
      ...p,
      imageUrl:
        p.imageUrl.startsWith('data:') && p.imageUrl.length > 160_000
          ? 'svg:generic'
          : p.imageUrl,
    }));
    const compactPayload: StorefrontCacheSnapshot = {
      ...fullPayload,
      settings: {
        ...fullPayload.settings,
        logoUrl:
          (fullPayload.settings.logoUrl || '').length > 200_000
            ? ''
            : fullPayload.settings.logoUrl,
        heroBannerUrl:
          (fullPayload.settings.heroBannerUrl || '').length > 200_000
            ? ''
            : fullPayload.settings.heroBannerUrl,
      },
      products: compactProducts,
    };
    localStorage.setItem(STOREFRONT_CACHE_KEY, JSON.stringify(compactPayload));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function readOrdersCache(mobile?: string): Order[] {
  try {
    const raw = localStorage.getItem(ORDERS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { mobile?: string; orders?: Order[] };
    if (!Array.isArray(parsed?.orders)) return [];
    if (mobile && parsed.mobile && parsed.mobile !== mobile) return [];
    return parsed.orders;
  } catch {
    return [];
  }
}

export function writeOrdersCache(orders: Order[], mobile?: string): void {
  try {
    localStorage.setItem(
      ORDERS_CACHE_KEY,
      JSON.stringify({
        mobile: mobile || '',
        orders: orders.slice(0, 30),
        updatedAt: Date.now(),
      }),
    );
  } catch {
    // Ignore quota errors
  }
}
