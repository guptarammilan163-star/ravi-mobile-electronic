/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AdminPanelModal } from './components/AdminPanelModal.tsx';
import { BottomNav, type NavTab } from './components/BottomNav.tsx';
import {
  CartCheckoutDrawer,
  type CartItem,
} from './components/CartCheckoutDrawer.tsx';
import { CategoryView, type CategoryFilter } from './components/CategoryView.tsx';
import { FloatingAssistWidget } from './components/FloatingAssistWidget.tsx';
import { Header } from './components/Header.tsx';
import { HomeView } from './components/HomeView.tsx';
import { LoyaltyCardView } from './components/LoyaltyCardView.tsx';
import { MobileFinanceModal } from './components/MobileFinanceModal.tsx';
import { OfferTicker } from './components/OfferTicker.tsx';
import { OrdersView } from './components/OrdersView.tsx';
import { PoliciesModal } from './components/PoliciesModal.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { ProfileDrawer } from './components/ProfileDrawer.tsx';
import {
  OfflineIndicator,
  PWAInstallBanner,
} from './components/PWAInstallPrompt.tsx';
import { QrScannerView } from './components/QrScannerView.tsx';
import { WishlistDrawer } from './components/WishlistDrawer.tsx';
import type { AppLanguage } from './lib/i18n.ts';
import { syncPwaAppIcons } from './lib/pwa-icon-sync.ts';
import { playOrderAlertChime } from './lib/sound.ts';
import {
  readOrdersCache,
  readStorefrontCache,
  writeOrdersCache,
  writeStorefrontCache,
} from './lib/storefront-cache.ts';
import { getBrowserSupabase } from './lib/supabase-client.ts';
import { mapOrderRow } from './lib/supabase-mappers.ts';
import {
  DEFAULT_CATEGORY_TAXONOMY,
  DEFAULT_DELIVERY_PINCODES,
  DEFAULT_SETTINGS,
  mergeWithDefaultServicePincodes,
  type CategoryTaxonomy,
  type Customer,
  type Order,
  type Product,
  type ProductRatingSummary,
  type ServicePincode,
  type StoreSettings,
} from './types.ts';

const ADMIN_LOCKOUT_STORAGE_KEY = 'rme_admin_lockout_until';

function getActiveAdminLockoutUntil(): number {
  try {
    const raw = localStorage.getItem(ADMIN_LOCKOUT_STORAGE_KEY);
    const until = Number(raw || 0);
    if (until > Date.now()) {
      return until;
    }
    if (raw) localStorage.removeItem(ADMIN_LOCKOUT_STORAGE_KEY);
    return 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rme_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('rme_language');
      if (saved === 'hi' || saved === 'en' || saved === 'hinglish') {
        return saved;
      }
      return 'en';
    } catch {
      return 'en';
    }
  });

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>('All');

  const initialCacheRef = useRef<ReturnType<typeof readStorefrontCache> | undefined>(
    undefined,
  );
  if (initialCacheRef.current === undefined) {
    initialCacheRef.current = readStorefrontCache();
  }
  const cachedStorefront = initialCacheRef.current;

  const [settings, setSettings] = useState<StoreSettings>(
    () => cachedStorefront?.settings || DEFAULT_SETTINGS,
  );
  const [categoryTaxonomy, setCategoryTaxonomy] = useState<CategoryTaxonomy[]>(
    () =>
      cachedStorefront?.categoryTaxonomy &&
      cachedStorefront.categoryTaxonomy.length > 0
        ? cachedStorefront.categoryTaxonomy
        : DEFAULT_CATEGORY_TAXONOMY,
  );
  const [products, setProducts] = useState<Product[]>(
    () => cachedStorefront?.products || [],
  );
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(
    () => !(cachedStorefront && cachedStorefront.products.length > 0),
  );
  const [reviewSummaries, setReviewSummaries] = useState<
    Record<string, ProductRatingSummary>
  >(() => cachedStorefront?.reviewSummaries || {});
  const [pincodes, setPincodes] = useState<ServicePincode[]>(() =>
    cachedStorefront?.pincodes && cachedStorefront.pincodes.length > 0
      ? mergeWithDefaultServicePincodes(
          cachedStorefront.pincodes,
          cachedStorefront.deliveryPincodes ??
            cachedStorefront.settings?.deliveryPincodes,
        )
      : DEFAULT_DELIVERY_PINCODES,
  );

  const [customer, setCustomer] = useState<Customer | null>(() => {
    try {
      const saved = localStorage.getItem('rme_customer');
      return saved ? (JSON.parse(saved) as Customer) : null;
    } catch {
      return null;
    }
  });
  const [customerOrders, setCustomerOrders] = useState<Order[]>(() =>
    readOrdersCache(),
  );
  const [adminOrders, setAdminOrders] = useState<Order[]>([]);

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('rme_wishlist');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('rme_cart');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [appliedQrCode, setAppliedQrCode] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [openReviewOnDetail, setOpenReviewOnDetail] = useState(false);
  const [financeModalOpen, setFinanceModalOpen] = useState(false);
  const [financeModalProduct, setFinanceModalProduct] =
    useState<Product | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState<boolean>(() => {
    try {
      if (getActiveAdminLockoutUntil() > Date.now()) {
        return false;
      }
      const params = new URLSearchParams(window.location.search);
      const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
      return (
        params.get('portal') === 'ravi-owner' || path === '/ravi-owner-portal'
      );
    } catch {
      return false;
    }
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [latestAlertOrder, setLatestAlertOrder] = useState<Order | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const pendingSharedProductIdRef = useRef<string | null>(
    (() => {
      try {
        const id = new URLSearchParams(window.location.search)
          .get('product')
          ?.trim();
        return id || null;
      } catch {
        return null;
      }
    })(),
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleToast = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ message?: string }>;
      const msg = customEvt.detail?.message?.trim();
      if (!msg) return;
      setToastMessage(msg);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setToastMessage(null), 2400);
    };
    window.addEventListener('rme:toast', handleToast);
    return () => {
      window.removeEventListener('rme:toast', handleToast);
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const sharedId = pendingSharedProductIdRef.current;
    if (!sharedId || products.length === 0) return;
    const matched = products.find((p) => p.id === sharedId);
    if (matched) {
      setSelectedProduct(matched);
      pendingSharedProductIdRef.current = null;
    }
  }, [products]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('rme_dark_mode', String(darkMode));
    } catch {
      // Ignore
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('rme_language', language);
    } catch {
      // Ignore
    }
  }, [language]);

  useEffect(() => {
    void syncPwaAppIcons(settings.logoUrl);
  }, [settings.logoUrl]);

  useEffect(() => {
    try {
      if (customer) {
        localStorage.setItem('rme_customer', JSON.stringify(customer));
      } else {
        localStorage.removeItem('rme_customer');
      }
    } catch {
      // Ignore
    }
  }, [customer]);

  useEffect(() => {
    try {
      localStorage.setItem('rme_wishlist', JSON.stringify(wishlistIds));
    } catch {
      // Ignore
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem('rme_cart', JSON.stringify(cart));
    } catch {
      // Ignore
    }
  }, [cart]);

  const fetchCustomerOrders = useCallback(async (mobile?: string) => {
    try {
      const query = mobile ? `?mobile=${encodeURIComponent(mobile)}` : '';
      const res = await fetch(`/api/orders${query}`);
      if (res.ok) {
        const data = await res.json();
        const nextOrders = (data.orders || []) as Order[];
        setCustomerOrders(nextOrders);
        writeOrdersCache(nextOrders, mobile);
      }
    } catch {
      // Ignore transient network errors; cached orders remain visible
    }
  }, []);

  const fetchCatalogAndData = useCallback(async () => {
    try {
      const requests: Promise<Response>[] = [fetch('/api/storefront')];
      if (adminToken) {
        requests.push(fetch('/api/products'));
        requests.push(
          fetch('/api/admin/orders', {
            headers: { Authorization: `Bearer ${adminToken}` },
          }),
        );
      }

      const [storeRes, fullProdRes, ordRes] = await Promise.all(requests);

      let nextSettings: StoreSettings | null = null;
      let nextTaxonomy: CategoryTaxonomy[] | null = null;
      let nextProducts: Product[] | null = null;
      let nextSummaries: Record<string, ProductRatingSummary> | null = null;
      let nextPincodes: ServicePincode[] | null = null;
      let nextDeliveryPincodes: StoreSettings['deliveryPincodes'];

      if (storeRes?.ok) {
        const sfData = await storeRes.json();
        if (sfData.settings) {
          nextSettings = sfData.settings as StoreSettings;
          setSettings(nextSettings);
        }
        if (Array.isArray(sfData.categoryTaxonomy)) {
          nextTaxonomy = sfData.categoryTaxonomy as CategoryTaxonomy[];
          setCategoryTaxonomy(nextTaxonomy);
        }
        if (Array.isArray(sfData.products)) {
          nextProducts = sfData.products as Product[];
          setProducts(nextProducts);
        }
        if (sfData.reviewSummaries && typeof sfData.reviewSummaries === 'object') {
          nextSummaries = sfData.reviewSummaries as Record<
            string,
            ProductRatingSummary
          >;
          setReviewSummaries(nextSummaries);
        }
        if (Array.isArray(sfData.pincodes) || Array.isArray(sfData.deliveryPincodes)) {
          nextDeliveryPincodes = sfData.deliveryPincodes;
          nextPincodes = mergeWithDefaultServicePincodes(
            sfData.pincodes || [],
            sfData.deliveryPincodes,
          );
          setPincodes(nextPincodes);
        }
      }

      // Admin receives full multi-photo product objects so Edit Product shows all 5 photos
      if (fullProdRes?.ok) {
        const fullData = await fullProdRes.json();
        if (Array.isArray(fullData.products)) {
          nextProducts = fullData.products as Product[];
          setProducts(nextProducts);
        }
      }

      if (ordRes?.ok) {
        const ordData = await ordRes.json();
        setAdminOrders(ordData.orders || []);
      }

      if (nextSettings && nextProducts) {
        writeStorefrontCache({
          settings: nextSettings,
          categoryTaxonomy: nextTaxonomy || DEFAULT_CATEGORY_TAXONOMY,
          products: nextProducts,
          reviewSummaries: nextSummaries || {},
          pincodes: nextPincodes || DEFAULT_DELIVERY_PINCODES,
          deliveryPincodes: nextDeliveryPincodes,
        });
      }
    } finally {
      setIsCatalogLoading(false);
    }
  }, [adminToken]);

  // Run initial storefront bootstrap, customer card sync & orders in parallel
  useEffect(() => {
    const identifier = customer?.mobile || customer?.qrId;
    const customerSyncPromise = identifier
      ? fetch(`/api/customers/by-qr/${encodeURIComponent(identifier)}`)
          .then(async (res) => {
            if (res.ok) {
              const data = await res.json();
              if (data.customer) setCustomer(data.customer as Customer);
            } else if (res.status === 404) {
              setCustomer(null);
            }
          })
          .catch(() => {})
      : Promise.resolve();

    void Promise.all([
      fetchCatalogAndData(),
      fetchCustomerOrders(customer?.mobile),
      customerSyncPromise,
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchCatalogAndData, customer?.id, customer?.mobile, fetchCustomerOrders]);

  useEffect(() => {
    if (isCatalogLoading || products.length === 0) return;
    writeStorefrontCache({
      settings,
      categoryTaxonomy,
      products,
      reviewSummaries,
      pincodes,
      deliveryPincodes: settings.deliveryPincodes,
    });
  }, [
    isCatalogLoading,
    settings,
    categoryTaxonomy,
    products,
    reviewSummaries,
    pincodes,
  ]);

  // Real-time Server-Sent Events
  useEffect(() => {
    const es = new EventSource('/api/events');

    es.addEventListener('product:created', (evt) => {
      const newProd = JSON.parse((evt as MessageEvent).data) as Product;
      setProducts((prev) =>
        prev.some((p) => p.id === newProd.id) ? prev : [newProd, ...prev],
      );
    });

    es.addEventListener('product:updated', (evt) => {
      const updated = JSON.parse((evt as MessageEvent).data) as Product;
      setProducts((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
    });

    es.addEventListener('product:deleted', (evt) => {
      const { id } = JSON.parse((evt as MessageEvent).data) as { id: string };
      setProducts((prev) => prev.filter((p) => p.id !== id));
    });

    es.addEventListener('settings:updated', (evt) => {
      const nextSettings = JSON.parse(
        (evt as MessageEvent).data,
      ) as StoreSettings;
      setSettings(nextSettings);
    });

    es.addEventListener('taxonomy:updated', (evt) => {
      const nextTaxonomy = JSON.parse(
        (evt as MessageEvent).data,
      ) as CategoryTaxonomy[];
      setCategoryTaxonomy(nextTaxonomy);
    });

    es.addEventListener('order:created', (evt) => {
      const newOrd = JSON.parse((evt as MessageEvent).data) as Order;
      setAdminOrders((prev) =>
        prev.some((o) => o.id === newOrd.id) ? prev : [newOrd, ...prev],
      );
      setCustomerOrders((prev) =>
        prev.some((o) => o.id === newOrd.id) ? prev : [newOrd, ...prev],
      );
      if (adminToken) {
        setLatestAlertOrder(newOrd);
        playOrderAlertChime();
      }
    });

    es.addEventListener('order:updated', (evt) => {
      const updated = JSON.parse((evt as MessageEvent).data) as Order;
      setAdminOrders((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o)),
      );
      setCustomerOrders((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o)),
      );
    });

    es.addEventListener('order:deleted', (evt) => {
      const { id } = JSON.parse((evt as MessageEvent).data) as { id: string };
      setAdminOrders((prev) => prev.filter((o) => o.id !== id));
      setCustomerOrders((prev) => prev.filter((o) => o.id !== id));
    });

    es.addEventListener('customer:updated', (evt) => {
      const updatedCust = JSON.parse((evt as MessageEvent).data) as Customer;
      setCustomer((prev) =>
        prev && prev.id === updatedCust.id ? updatedCust : prev,
      );
    });

    es.addEventListener('pincodes:updated', (evt) => {
      const nextPincodes = JSON.parse(
        (evt as MessageEvent).data,
      ) as ServicePincode[];
      setPincodes(
        nextPincodes.map((p) => ({
          ...p,
          pincode: (p.pincode ?? '').toString().trim(),
        })),
      );
    });

    es.addEventListener('review:created', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          productId?: string;
          summary?: ProductRatingSummary;
        };
        if (payload.productId && payload.summary) {
          setReviewSummaries((prev) => ({
            ...prev,
            [payload.productId as string]: payload.summary as ProductRatingSummary,
          }));
        }
      } catch {
        // Ignore malformed event
      }
    });

    return () => {
      es.close();
    };
  }, [adminToken]);

  // Supabase Realtime postgres_changes sync across devices
  useEffect(() => {
    const sb = getBrowserSupabase();
    if (!sb) return;

    const channel = sb
      .channel('rme-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => {
          void fetchCatalogAndData();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'service_pincodes' },
        () => {
          void fetchCatalogAndData();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_settings' },
        () => {
          void fetchCatalogAndData();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customers' },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (!row?.id || !customer || String(row.id) !== customer.id) return;
          const identifier = customer.mobile || customer.qrId;
          void fetch(`/api/customers/by-qr/${encodeURIComponent(identifier)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.customer) setCustomer(d.customer as Customer);
            })
            .catch(() => {});
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          if (!payload.new) return;
          const newOrd = mapOrderRow(payload.new as Record<string, unknown>);
          setAdminOrders((prev) =>
            prev.some((o) => o.id === newOrd.id) ? prev : [newOrd, ...prev],
          );
          if (!customer?.mobile || newOrd.mobile === customer.mobile) {
            setCustomerOrders((prev) =>
              prev.some((o) => o.id === newOrd.id) ? prev : [newOrd, ...prev],
            );
          }
          if (adminToken) {
            setLatestAlertOrder((prev) => {
              if (prev?.id !== newOrd.id) {
                playOrderAlertChime();
              }
              return newOrd;
            });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          if (!payload.new) return;
          const updated = mapOrderRow(payload.new as Record<string, unknown>);
          setAdminOrders((prev) =>
            prev.map((o) => (o.id === updated.id ? updated : o)),
          );
          setCustomerOrders((prev) =>
            prev.map((o) => (o.id === updated.id ? updated : o)),
          );
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'orders' },
        (payload) => {
          const deletedId = (payload.old as Record<string, unknown> | undefined)
            ?.id;
          if (!deletedId) {
            void fetchCatalogAndData();
            return;
          }
          const id = String(deletedId);
          setAdminOrders((prev) => prev.filter((o) => o.id !== id));
          setCustomerOrders((prev) => prev.filter((o) => o.id !== id));
        },
      )
      .subscribe();

    return () => {
      void sb.removeChannel(channel);
    };
  }, [adminToken, customer, fetchCatalogAndData]);

  const cartQuantities = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cart) {
      map[item.product.id] = (map[item.product.id] || 0) + item.quantity;
    }
    return map;
  }, [cart]);

  const cartTotalCount = useMemo(
    () => cart.reduce((s, i) => s + i.quantity, 0),
    [cart],
  );

  const wishlistProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds],
  );

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId],
    );
  };

  const handleAddToCart = (product: Product, selectedColor?: string) => {
    const cleanColor = selectedColor?.trim() || undefined;
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) =>
          i.product.id === product.id &&
          (i.selectedColor || '') === (cleanColor || ''),
      );
      if (idx !== -1) {
        return prev.map((i, k) =>
          k === idx ? { ...i, quantity: Math.min(20, i.quantity + 1) } : i,
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          ...(cleanColor ? { selectedColor: cleanColor } : {}),
        },
      ];
    });
  };

  const handleBuyNow = (product: Product, selectedColor?: string) => {
    handleAddToCart(product, selectedColor);
    setSelectedProduct(null);
    setOpenReviewOnDetail(false);
    setCartOpen(true);
  };

  const handleUpdateQty = (
    productId: string,
    delta: number,
    selectedColor?: string,
  ) => {
    const cleanColor = selectedColor?.trim() || '';
    setCart((prev) =>
      prev
        .map((i) =>
          i.product.id === productId && (i.selectedColor || '') === cleanColor
            ? { ...i, quantity: i.quantity + delta }
            : i,
        )
        .filter((i) => i.quantity > 0),
    );
  };

  const handleRemoveCartItem = (productId: string, selectedColor?: string) => {
    const cleanColor = selectedColor?.trim() || '';
    setCart((prev) =>
      prev.filter(
        (i) =>
          !(
            i.product.id === productId &&
            (i.selectedColor || '') === cleanColor
          ),
      ),
    );
  };

  const handleBrowseCategory = (cat: CategoryFilter) => {
    setSelectedCategory(cat);
    setActiveTab('category');
  };

  const handleOpenFinanceModal = (product: Product | null) => {
    setFinanceModalProduct(product);
    setFinanceModalOpen(true);
  };

  const handleOrderPlaced = (order: Order, updatedCustomer?: Customer) => {
    setCart([]);
    setCartOpen(false);
    if (updatedCustomer) {
      setCustomer(updatedCustomer);
    }
    setCustomerOrders((prev) =>
      prev.some((o) => o.id === order.id) ? prev : [order, ...prev],
    );
    setActiveTab('my-order');
  };

  const activeOrderCount = customerOrders.filter(
    (o) => o.status !== 'Delivered' && o.status !== 'Cancelled',
  ).length;

  const handleSecretAdminTrigger = () => {
    if (getActiveAdminLockoutUntil() > Date.now()) {
      return;
    }
    setAdminOpen(true);
  };

  const handleAdminLockout = (untilTimestamp?: number) => {
    const lockedUntil =
      typeof untilTimestamp === 'number' && untilTimestamp > Date.now()
        ? untilTimestamp
        : Date.now() + 5 * 60 * 1000;
    try {
      localStorage.setItem(ADMIN_LOCKOUT_STORAGE_KEY, String(lockedUntil));
    } catch {
      // Ignore storage error
    }
    setAdminToken(null);
    setAdminOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <Header
        darkMode={darkMode}
        logoUrl={settings.logoUrl}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        wishlistCount={wishlistProducts.length}
        cartCount={cartTotalCount}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenWishlist={() => setWishlistOpen(true)}
        onOpenCart={() => setCartOpen(true)}
        onLogoClick={() => setActiveTab('home')}
        onSecretAdminTrigger={handleSecretAdminTrigger}
      />

      <OfferTicker
        text={settings.offerTickerText}
        enabled={settings.offerTickerEnabled}
        scheduleStart={settings.offerScheduleStart}
        scheduleEnd={settings.offerScheduleEnd}
      />

      <PWAInstallBanner language={language} logoUrl={settings.logoUrl} />

      <main>
        {activeTab === 'home' && (
          <HomeView
            products={products}
            pincodes={pincodes}
            deliveryPincodes={settings.deliveryPincodes}
            customer={customer}
            language={language}
            heroBannerUrl={settings.heroBannerUrl}
            repairBanner={settings.repairBanner}
            featuredProductsLimit={settings.featuredProductsLimit}
            cardDiscountPercent={settings.storeCardDiscountPercent}
            wishlistIds={wishlistIds}
            cartQuantities={cartQuantities}
            reviewSummaries={reviewSummaries}
            isLoading={isCatalogLoading}
            onToggleWishlist={handleToggleWishlist}
            onAddToCart={handleAddToCart}
            onSelectProduct={(prod) => {
              setOpenReviewOnDetail(false);
              setSelectedProduct(prod);
            }}
            onBrowseCategory={handleBrowseCategory}
            onOpenCard={() => setActiveTab('my-card')}
            onOpenPolicies={() => setPoliciesOpen(true)}
            onOpenFinanceModal={handleOpenFinanceModal}
          />
        )}

        {activeTab === 'category' && (
          <CategoryView
            products={products}
            categoryTaxonomy={categoryTaxonomy}
            selectedCategory={selectedCategory}
            language={language}
            cardDiscountPercent={settings.storeCardDiscountPercent}
            onSelectCategory={setSelectedCategory}
            wishlistIds={wishlistIds}
            cartQuantities={cartQuantities}
            reviewSummaries={reviewSummaries}
            isLoading={isCatalogLoading}
            onToggleWishlist={handleToggleWishlist}
            onAddToCart={handleAddToCart}
            onSelectProduct={(prod) => {
              setOpenReviewOnDetail(false);
              setSelectedProduct(prod);
            }}
            onCheckEmi={(prod) => handleOpenFinanceModal(prod)}
          />
        )}

        {activeTab === 'qr-scan' && (
          <QrScannerView
            products={products}
            onApplyCustomerQr={(scannedCust) => {
              setAppliedQrCode(scannedCust.qrId);
              if (!customer) setCustomer(scannedCust);
              setCartOpen(true);
            }}
            onOpenProduct={(prod) => {
              setOpenReviewOnDetail(false);
              setSelectedProduct(prod);
            }}
          />
        )}

        {activeTab === 'my-card' && (
          <LoyaltyCardView
            customer={customer}
            language={language}
            logoUrl={settings.logoUrl}
            settings={settings}
            loyaltyTiers={settings.loyaltyTiers}
            onLoginSuccess={(c) => setCustomer(c)}
          />
        )}

        {activeTab === 'my-order' && (
          <OrdersView
            orders={customerOrders}
            customer={customer}
            language={language}
            logoUrl={settings.logoUrl}
            onLookupByMobile={(mob) => void fetchCustomerOrders(mob)}
            onRateProduct={(productId) => {
              const matched = products.find((p) => p.id === productId);
              if (matched) {
                setOpenReviewOnDetail(true);
                setSelectedProduct(matched);
              }
            }}
          />
        )}
      </main>

      <OfflineIndicator />

      {!adminOpen && !cartOpen && <FloatingAssistWidget language={language} />}

      <BottomNav
        activeTab={activeTab}
        language={language}
        onChangeTab={setActiveTab}
        activeOrderCount={activeOrderCount}
      />

      <ProductDetailModal
        product={selectedProduct}
        allProducts={products}
        pincodes={pincodes}
        deliveryPincodes={settings.deliveryPincodes}
        cardDiscountPercent={settings.storeCardDiscountPercent}
        isWishlisted={
          selectedProduct ? wishlistIds.includes(selectedProduct.id) : false
        }
        wishlistIds={wishlistIds}
        cartQuantities={cartQuantities}
        reviewSummaries={reviewSummaries}
        customer={customer}
        initialSummary={
          selectedProduct ? reviewSummaries[selectedProduct.id] : undefined
        }
        initialShowReviewForm={openReviewOnDetail}
        onClose={() => {
          setSelectedProduct(null);
          setOpenReviewOnDetail(false);
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('product')) {
              url.searchParams.delete('product');
              window.history.replaceState({}, '', url.pathname + url.search + url.hash);
            }
          } catch {
            // Ignore history errors
          }
        }}
        onSelectProduct={(nextProd) => {
          setOpenReviewOnDetail(false);
          setSelectedProduct(nextProd);
        }}
        onToggleWishlist={handleToggleWishlist}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        onCheckEmi={(prod) => handleOpenFinanceModal(prod)}
        onReviewSubmitted={(productId, nextSummary) =>
          setReviewSummaries((prev) => ({
            ...prev,
            [productId]: nextSummary,
          }))
        }
      />

      <MobileFinanceModal
        open={financeModalOpen}
        product={financeModalProduct}
        onClose={() => setFinanceModalOpen(false)}
      />

      <CartCheckoutDrawer
        open={cartOpen}
        items={cart}
        pincodes={pincodes}
        deliveryPincodes={settings.deliveryPincodes}
        customer={customer}
        appliedQrCode={appliedQrCode}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onOrderPlaced={handleOrderPlaced}
      />

      <WishlistDrawer
        open={wishlistOpen}
        products={wishlistProducts}
        onClose={() => setWishlistOpen(false)}
        onRemove={handleToggleWishlist}
        onAddToCart={handleAddToCart}
      />

      <ProfileDrawer
        open={profileOpen}
        customer={customer}
        language={language}
        onChangeLanguage={setLanguage}
        logoUrl={settings.logoUrl}
        settings={settings}
        onClose={() => setProfileOpen(false)}
        onLoginCustomer={(c) => setCustomer(c)}
        onLogoutCustomer={() => setCustomer(null)}
        onOpenPolicies={() => setPoliciesOpen(true)}
      />

      <PoliciesModal
        open={policiesOpen}
        language={language}
        onClose={() => setPoliciesOpen(false)}
      />

      <AdminPanelModal
        open={adminOpen}
        adminToken={adminToken}
        products={products}
        pincodes={pincodes}
        orders={adminOrders}
        categoryTaxonomy={categoryTaxonomy}
        settings={settings}
        latestAlertOrder={latestAlertOrder}
        onDismissAlert={() => setLatestAlertOrder(null)}
        onAuthSuccess={(token) => {
          setAdminToken(token);
        }}
        onLockout={handleAdminLockout}
        onLogout={() => {
          setAdminToken(null);
          setLatestAlertOrder(null);
        }}
        onClose={() => setAdminOpen(false)}
        onRefreshData={fetchCatalogAndData}
        onSettingsUpdated={(next) => setSettings(next)}
        onTaxonomyUpdated={(next) => setCategoryTaxonomy(next)}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-bold shadow-xl inline-flex items-center gap-2 whitespace-nowrap pointer-events-none"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
