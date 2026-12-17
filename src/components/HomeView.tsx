import React, { useMemo } from 'react';
import {
  ArrowRight,
  BadgePercent,
  CreditCard,
  FileText,
  Gamepad2,
  MapPin,
  Phone,
  ShieldCheck,
  Smartphone,
  Speaker,
  Sun,
  Watch,
} from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';
import {
  normalizeFeaturedProductsLimit,
  type Customer,
  type MainCategory,
  type Product,
  type ProductRatingSummary,
  type RepairBannerSettings,
  type ServicePincode,
  type ServicePincodeRule,
} from '../types.ts';
import type { CategoryFilter } from './CategoryView.tsx';
import { CscServicesSection } from './CscServicesSection.tsx';
import { DeliveryPincodeChecker } from './DeliveryPincodeChecker.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ProductSkeletonGrid } from './ProductSkeletonGrid.tsx';
import { RepairBannerSection } from './RepairBannerSection.tsx';

interface HomeViewProps {
  products: Product[];
  pincodes: ServicePincode[];
  deliveryPincodes?: Array<string | ServicePincodeRule>;
  customer: Customer | null;
  language?: AppLanguage;
  heroBannerUrl?: string;
  repairBanner?: RepairBannerSettings;
  featuredProductsLimit?: number;
  cardDiscountPercent?: number;
  wishlistIds: string[];
  cartQuantities: Record<string, number>;
  reviewSummaries?: Record<string, ProductRatingSummary>;
  isLoading?: boolean;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, selectedColor?: string) => void;
  onSelectProduct: (product: Product) => void;
  onBrowseCategory: (category: CategoryFilter) => void;
  onOpenCard: () => void;
  onOpenPolicies: () => void;
  onOpenFinanceModal: (product: Product | null) => void;
}

const CATEGORY_QUICK_LINKS: {
  category: CategoryFilter;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { category: 'Mobiles', subtitle: 'Keypad & Android', icon: Smartphone },
  {
    category: 'Accessories',
    subtitle: 'Audio, Battery & Covers',
    icon: Speaker,
  },
  {
    category: 'Fashion',
    subtitle: 'Watch, Chashma, Belt & Purse',
    icon: Watch,
  },
  {
    category: 'Electronics & Solar',
    subtitle: 'Solar, Fan, Cooler & Wire',
    icon: Sun,
  },
  {
    category: 'Kids & Toys',
    subtitle: 'Toys, RC Cars & Games',
    icon: Gamepad2,
  },
  {
    category: 'CSC Services',
    subtitle: 'Aadhaar, PAN, Ayushman & Studio',
    icon: FileText,
  },
];

export const HomeView: React.FC<HomeViewProps> = ({
  products,
  pincodes,
  deliveryPincodes,
  customer,
  language = 'en',
  heroBannerUrl,
  repairBanner,
  featuredProductsLimit,
  cardDiscountPercent,
  wishlistIds,
  cartQuantities,
  reviewSummaries,
  isLoading = false,
  onToggleWishlist,
  onAddToCart,
  onSelectProduct,
  onBrowseCategory,
  onOpenCard,
  onOpenPolicies,
  onOpenFinanceModal,
}) => {
  const t = getTranslations(language);
  const displayLimit = normalizeFeaturedProductsLimit(featuredProductsLimit);
  const featured = useMemo(() => {
    const sorted = [...products].sort((a, b) => {
      const aFeat = a.isFeatured ? 0 : 1;
      const bFeat = b.isFeatured ? 0 : 1;
      if (aFeat !== bFeat) return aFeat - bFeat;
      return (a.featuredPriority ?? 99) - (b.featuredPriority ?? 99);
    });
    return sorted.slice(0, displayLimit);
  }, [products, displayLimit]);

  return (
    <div className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-2.5 sm:pt-4 pb-24 space-y-4 sm:space-y-7">
      {/* Compact 2-Part Storefront Hero + 0% Finance Suvidha Strip */}
      <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-[#DC2626] via-red-600 to-red-800 border-2 border-[#FACC15] shadow-lg">
        <div className="bg-[#FACC15] text-slate-950 px-2.5 sm:px-6 py-1 sm:py-1.5 text-center text-[10px] sm:text-xs font-extrabold tracking-tight truncate sm:whitespace-normal">
          रवि मोबाइल एण्ड इलेक्ट्रॉनिक | पोड़ी कला, शहडोल (म.प्र.) | प्रोप्रा. रावेन्द्र गुप्ता -{' '}
          <span className="font-mono tabular-nums">7999697974</span>
        </div>

        {/* Side-by-Side 2-Part Split (Text/CTAs Left + Store Banner Image Right) */}
        <div className="grid grid-cols-12 items-stretch">
          <div className="col-span-7 sm:col-span-6 p-3 sm:p-6 flex flex-col justify-between gap-2.5 sm:gap-4 z-10">
            <div className="space-y-1.5 sm:space-y-2.5">
              <h1 className="font-display text-sm sm:text-2xl lg:text-3xl font-extrabold text-white leading-snug [text-wrap:balance]">
                {t.home.heroTitle}
              </h1>
              <div className="p-[1.5px] rounded-xl bg-gradient-to-r from-[#FACC15] via-cyan-300 to-amber-300 shadow-sm max-w-xl">
                <div className="rounded-[10px] bg-slate-950/85 px-2 py-1.5 sm:px-3.5 sm:py-2.5">
                  <p className="text-[10px] sm:text-xs font-bold text-[#FEF08A] leading-snug line-clamp-3 sm:line-clamp-none">
                    पोड़ी कला एवं ब्यौहारी क्षेत्र में असली एंड्रॉइड व कीपैड मोबाइल, फैशन एक्सेसरीज, पंखा, कूलर, बिजली तार और सोलर बैकअप किट की भरोसेमंद लोकल डिलीवरी।
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => onBrowseCategory('Mobiles' as MainCategory)}
                className="min-h-[34px] sm:min-h-[42px] px-2.5 sm:px-4 py-1.5 rounded-lg sm:rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-slate-950 text-[11px] sm:text-sm font-extrabold inline-flex items-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap shadow-sm"
              >
                <span>{t.home.exploreCatalog}</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenCard}
                className="min-h-[34px] sm:min-h-[42px] px-2.5 sm:px-3.5 py-1.5 rounded-lg sm:rounded-xl bg-slate-950/40 hover:bg-slate-950/55 text-white border border-white/30 text-[11px] sm:text-sm font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>
                  {customer
                    ? `${customer.qrId} (${customer.tierPercent}%)`
                    : t.home.getQrCard}
                </span>
              </button>
            </div>
          </div>

          <div className="col-span-5 sm:col-span-6 relative min-h-[142px] sm:min-h-[220px]">
            <img
              src={
                heroBannerUrl ||
                '/src/assets/images/hero_electronics_store_1797186275158.jpg'
              }
              alt="रवि मोबाइल एण्ड इलेक्ट्रॉनिक flagship smartphones, earbuds, power bank, watch, and solar lamp"
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover absolute inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#DC2626] via-[#DC2626]/20 to-transparent pointer-events-none" />
          </div>
        </div>

        {/* Sleek Single-Row 0% Mobile Finance Suvidha Strip */}
        <div className="px-3 py-2 sm:px-5 sm:py-2.5 bg-white text-emerald-900 border-t border-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm font-extrabold text-emerald-800 min-w-0">
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <BadgePercent className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <span className="truncate">{t.home.financeBadge}</span>
          </div>
          <button
            type="button"
            onClick={() => onOpenFinanceModal(null)}
            className="min-h-[30px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1 rounded-lg sm:rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            {t.home.checkEmiBtn}
          </button>
        </div>
      </section>

      {/* Above-the-Fold Compact Categories & CSC Strip */}
      <section aria-labelledby="categories-heading" className="space-y-2 sm:space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="categories-heading"
            className="font-display text-sm sm:text-xl font-bold text-slate-900 dark:text-white"
          >
            {t.home.shopByDept}
          </h2>
          <button
            type="button"
            onClick={() => onBrowseCategory('All')}
            className="text-[11px] sm:text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            {t.home.viewAll}
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-3">
          {CATEGORY_QUICK_LINKS.map((item) => {
            const Icon = item.icon;
            const localizedCat =
              t.category.labels[item.category as keyof typeof t.category.labels] ||
              item.category;
            return (
              <button
                key={item.category}
                type="button"
                onClick={() => onBrowseCategory(item.category)}
                className="p-1.5 sm:p-3 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-red-600/60 dark:hover:border-red-500/60 transition-colors flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-1 sm:gap-2.5 min-h-[64px] sm:min-h-[68px]"
              >
                <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-red-50 dark:bg-slate-800 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <div className="min-w-0 w-full">
                  <div className="font-bold sm:font-semibold text-[10px] sm:text-xs text-slate-900 dark:text-white leading-tight line-clamp-2 sm:truncate">
                    {localizedCat}
                  </div>
                  <div className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Collection Grid (2-Column Meesho Style Right Below Categories) */}
      <section aria-labelledby="featured-heading" className="space-y-2.5 sm:space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="featured-heading"
              className="font-display text-sm sm:text-xl font-bold text-slate-900 dark:text-white"
            >
              {t.home.featuredTitle}
            </h2>
            <p className="text-[11px] sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {t.home.featuredSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onBrowseCategory('All')}
            className="text-[11px] sm:text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap"
          >
            {t.home.viewAll}
          </button>
        </div>

        {isLoading && featured.length === 0 ? (
          <ProductSkeletonGrid count={Math.min(12, displayLimit)} />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {featured.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlistIds.includes(product.id)}
                inCartQty={cartQuantities[product.id] || 0}
                cardDiscountPercent={cardDiscountPercent}
                ratingSummary={reviewSummaries?.[product.id]}
                onToggleWishlist={onToggleWishlist}
                onAddToCart={onAddToCart}
                onSelect={onSelectProduct}
                onCheckEmi={(p) => onOpenFinanceModal(p)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Vibrant Mobile Repairing Services Banner */}
      <RepairBannerSection
        title={t.home.repairTitle}
        subtitle={t.home.repairSub}
        repairBanner={repairBanner}
      />

      {/* Online & CSC Services (ऑनलाइन व सरकारी सेवाएं) */}
      <CscServicesSection />

      {/* Home Delivery PIN Code Availability Checker */}
      <section aria-label="Delivery PIN Code Availability Checker">
        <DeliveryPincodeChecker
          pincodes={pincodes}
          settingsDeliveryPincodes={deliveryPincodes}
        />
      </section>

      {/* Store Info & Grievance Footer */}
      <footer className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="grid sm:grid-cols-3 gap-5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{t.home.storeAddressHeading}</span>
            </div>
            <p className="leading-relaxed">
              Ravi Mobile and Electronic, SBI Kiosk ke paas, Main Road, Pondi
              Kala (Near Beohari), Dist. Shahdol, Madhya Pradesh
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>{t.home.grievanceHeading}</span>
            </div>
            <p className="leading-relaxed">
              Ravendra Gupta (Ravi)
              <br />
              Mobile:{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                7999697974
              </span>
            </p>
          </div>

          <div className="space-y-2 flex flex-col justify-between">
            <div className="space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{t.home.policiesHeading}</span>
              </div>
              <p>2-Day Manufacturing Defect Replacement · Original Box Required</p>
            </div>
            <button
              type="button"
              onClick={onOpenPolicies}
              className="self-start text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              {t.home.readPoliciesBtn}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
