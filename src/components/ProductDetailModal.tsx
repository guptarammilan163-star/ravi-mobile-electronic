import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgePercent,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  MessageSquarePlus,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { compressImageFiles } from '../lib/image-compress.ts';
import { shareProduct } from '../lib/product-share.ts';
import {
  computeProductRatingSummary,
  getCategoryAttributeFields,
  getProductColors,
  getProductImages,
  normalizeStoreCardDiscountPercent,
  type Customer,
  type Product,
  type ProductRatingSummary,
  type ProductReview,
  type ServicePincode,
  type ServicePincodeRule,
} from '../types.ts';
import { DeliveryPincodeChecker } from './DeliveryPincodeChecker.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ProductVisual } from './ProductVisual.tsx';
import { QrCodeCanvas } from './QrCodeCanvas.tsx';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts?: Product[];
  pincodes: ServicePincode[];
  deliveryPincodes?: Array<string | ServicePincodeRule>;
  cardDiscountPercent?: number;
  isWishlisted: boolean;
  wishlistIds?: string[];
  cartQuantities?: Record<string, number>;
  reviewSummaries?: Record<string, ProductRatingSummary>;
  customer?: Customer | null;
  initialSummary?: ProductRatingSummary;
  initialShowReviewForm?: boolean;
  onClose: () => void;
  onSelectProduct?: (product: Product) => void;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (product: Product, selectedColor?: string) => void;
  onBuyNow: (product: Product, selectedColor?: string) => void;
  onCheckEmi: (product: Product) => void;
  onReviewSubmitted?: (
    productId: string,
    summary: ProductRatingSummary,
  ) => void;
}

const COLOR_DOT_CLASSES: Record<string, string> = {
  black: 'bg-slate-950',
  'matte black': 'bg-slate-900',
  midnight: 'bg-slate-900',
  blue: 'bg-blue-600',
  'royal blue': 'bg-blue-700',
  navy: 'bg-blue-900',
  sky: 'bg-sky-400',
  red: 'bg-red-600',
  crimson: 'bg-rose-700',
  gold: 'bg-amber-400',
  silver: 'bg-slate-300',
  grey: 'bg-slate-500',
  gray: 'bg-slate-500',
  white: 'bg-white',
  green: 'bg-emerald-600',
  mint: 'bg-emerald-300',
  yellow: 'bg-yellow-400',
  orange: 'bg-orange-500',
  purple: 'bg-purple-600',
  violet: 'bg-violet-600',
  pink: 'bg-pink-400',
  'rose gold': 'bg-rose-300',
  brown: 'bg-amber-800',
  multicolor: 'bg-gradient-to-tr from-rose-500 via-amber-400 to-blue-600',
};

function resolveColorDotClass(colorName: string): string {
  const lower = colorName.trim().toLowerCase();
  if (COLOR_DOT_CLASSES[lower]) return COLOR_DOT_CLASSES[lower];
  for (const [key, cls] of Object.entries(COLOR_DOT_CLASSES)) {
    if (lower.includes(key)) return cls;
  }
  return 'bg-slate-400';
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  allProducts = [],
  pincodes,
  deliveryPincodes,
  cardDiscountPercent,
  isWishlisted,
  wishlistIds = [],
  cartQuantities = {},
  reviewSummaries,
  customer,
  initialSummary,
  initialShowReviewForm = false,
  onClose,
  onSelectProduct,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onCheckEmi,
  onReviewSubmitted,
}) => {
  const [copiedShare, setCopiedShare] = useState(false);
  const [detailedProduct, setDetailedProduct] = useState<Product | null>(product);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  // Ratings & Reviews state
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [summary, setSummary] = useState<ProductRatingSummary>(
    initialSummary || computeProductRatingSummary([]),
  );
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewName, setReviewName] = useState(customer?.name || '');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([]);
  const [compressingPhotos, setCompressingPhotos] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const productSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const reviewsSectionRef = useRef<HTMLElement | null>(null);
  const reviewPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const sameCategoryProducts = useMemo(() => {
    if (!product) return [];
    const list = allProducts.filter((p) => p.category === product.category);
    return list.some((p) => p.id === product.id) ? list : [product, ...list];
  }, [allProducts, product]);

  const currentCatIndex = product
    ? sameCategoryProducts.findIndex((p) => p.id === product.id)
    : -1;

  const canSwitchCategoryProduct =
    sameCategoryProducts.length > 1 && Boolean(onSelectProduct);

  const prevCategoryProduct =
    canSwitchCategoryProduct && currentCatIndex >= 0
      ? sameCategoryProducts[
          (currentCatIndex - 1 + sameCategoryProducts.length) %
            sameCategoryProducts.length
        ]
      : null;

  const nextCategoryProduct =
    canSwitchCategoryProduct && currentCatIndex >= 0
      ? sameCategoryProducts[(currentCatIndex + 1) % sameCategoryProducts.length]
      : null;

  const similarProducts = useMemo(() => {
    if (!product) return [];
    return sameCategoryProducts.filter((p) => p.id !== product.id);
  }, [sameCategoryProducts, product]);

  const handleSwitchProduct = (target: Product | null) => {
    if (!target || !onSelectProduct || target.id === product?.id) return;
    onSelectProduct(target);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Reset gallery, selected color & lazily fetch full gallery + reviews when product opens/changes
  useEffect(() => {
    setDetailedProduct(product);
    if (!product) return;
    const productColors = getProductColors(product);
    setActiveImgIdx(0);
    setSelectedColor(productColors[0] || '');
    setAddedFeedback(false);
    setShowReviewForm(initialShowReviewForm);
    setReviewRating(5);
    setReviewName(customer?.name || '');
    setReviewComment('');
    setReviewPhotos([]);
    setReviewError('');
    setReviewSuccess('');
    setLightboxPhoto(null);
    setReviews([]);
    setSummary(
      reviewSummaries?.[product.id] ||
        initialSummary ||
        computeProductRatingSummary([]),
    );

    if (!initialShowReviewForm) {
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }

    let cancelled = false;
    setLoadingReviews(true);
    void fetch(`/api/products/${encodeURIComponent(product.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.product && typeof data.product === 'object') {
          setDetailedProduct(data.product as Product);
          const hydratedColors = getProductColors(data.product as Product);
          if (hydratedColors.length > 0) {
            setSelectedColor((prev) => prev || hydratedColors[0]);
          }
        }
        const list = Array.isArray(data.reviews)
          ? (data.reviews as ProductReview[])
          : [];
        setReviews(list);
        if (data.summary) {
          setSummary(data.summary as ProductRatingSummary);
        } else {
          setSummary(computeProductRatingSummary(list));
        }
      })
      .catch(() => {
        // Ignore transient network errors
      })
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });

    if (initialShowReviewForm) {
      setTimeout(() => {
        reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }

    return () => {
      cancelled = true;
    };
  }, [product?.id, initialShowReviewForm]);

  useEffect(() => {
    if (customer?.name && !reviewName) {
      setReviewName(customer.name);
    }
  }, [customer?.name]);

  useEffect(() => {
    if (!product || !canSwitchCategoryProduct || lightboxPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSwitchProduct(prevCategoryProduct);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSwitchProduct(nextCategoryProduct);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    product?.id,
    canSwitchCategoryProduct,
    lightboxPhoto,
    prevCategoryProduct?.id,
    nextCategoryProduct?.id,
  ]);

  if (!product) return null;

  const activeProduct =
    detailedProduct && detailedProduct.id === product.id
      ? detailedProduct
      : product;
  const images = getProductImages(activeProduct);
  const safeImgIdx = activeImgIdx < images.length ? activeImgIdx : 0;
  const activeImage = images[safeImgIdx];
  const colors = getProductColors(activeProduct);

  const handlePrevImage = () => {
    setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleNextImage = () => {
    setActiveImgIdx((prev) => (prev + 1) % images.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 40) {
      e.stopPropagation();
      if (delta < 0) handleNextImage();
      else handlePrevImage();
    }
  };

  const handleProductTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    productSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleProductTouchEnd = (e: React.TouchEvent) => {
    const start = productSwipeStartRef.current;
    productSwipeStartRef.current = null;
    if (!start || !canSwitchCategoryProduct) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        handleSwitchProduct(nextCategoryProduct);
      } else {
        handleSwitchProduct(prevCategoryProduct);
      }
    }
  };

  const handleShare = async () => {
    const result = await shareProduct(product);
    if (result === 'copied') {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    }
  };

  const handleAddClick = () => {
    if (!product.inStock) return;
    onAddToCart(product, selectedColor || undefined);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1600);
  };

  const handleBuyNowClick = () => {
    if (!product.inStock) return;
    onBuyNow(product, selectedColor || undefined);
  };

  const handleReviewPhotoFiles = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = e.target.files;
    e.target.value = '';
    if (!files || files.length === 0) return;

    const remaining = Math.max(0, 3 - reviewPhotos.length);
    if (remaining === 0) {
      setReviewError('You can attach up to 3 review photos.');
      return;
    }

    setCompressingPhotos(true);
    setReviewError('');
    try {
      const compressed = await compressImageFiles(files, remaining, {
        maxDimension: 800,
        quality: 0.72,
        maxBytes: 120_000,
      });
      setReviewPhotos((prev) => [...prev, ...compressed].slice(0, 3));
    } catch {
      setReviewError('Could not process review photos. Please try another photo.');
    } finally {
      setCompressingPhotos(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess('');

    if (!reviewName.trim()) {
      setReviewError('Please enter your name.');
      return;
    }
    if (reviewComment.trim().length < 2) {
      setReviewError('Please write a short review about this product.');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(product.id)}/reviews`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rating: reviewRating,
            customerName: reviewName.trim(),
            customerId: customer?.id,
            customerMobile: customer?.mobile,
            comment: reviewComment.trim(),
            photos: reviewPhotos,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Could not save review.');
        return;
      }
      const nextReviews = Array.isArray(data.reviews)
        ? (data.reviews as ProductReview[])
        : [data.review as ProductReview, ...reviews];
      const nextSummary =
        (data.summary as ProductRatingSummary) ||
        computeProductRatingSummary(nextReviews);
      setReviews(nextReviews);
      setSummary(nextSummary);
      onReviewSubmitted?.(product.id, nextSummary);
      setReviewComment('');
      setReviewPhotos([]);
      setShowReviewForm(false);
      setReviewSuccess('Thank you! Your rating & review has been published.');
    } catch {
      setReviewError('Network error while submitting review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const line1DiscountPct =
    product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0;
  const resolvedCardDiscount =
    normalizeStoreCardDiscountPercent(cardDiscountPercent);
  const finalCardPrice = Math.max(
    1,
    Math.round(product.price * (1 - resolvedCardDiscount / 100)),
  );
  const attrFields = getCategoryAttributeFields(product.category);
  const populatedAttrs = attrFields.filter(
    (f) => product.attributes && product.attributes[f.key],
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
    >
      <div className="w-full max-w-3xl max-h-[92vh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Header with Category Product Switch Controls */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0 flex items-center gap-2 pr-1">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
              {product.category} · {product.subcategory}
            </div>
            {canSwitchCategoryProduct && currentCatIndex >= 0 && (
              <span className="shrink-0 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                {currentCatIndex + 1}/{sameCategoryProducts.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canSwitchCategoryProduct && (
              <div className="flex items-center gap-1 mr-1">
                <span className="hidden sm:inline text-[11px] font-medium text-slate-400 mr-1">
                  Swipe / Browse
                </span>
                <button
                  type="button"
                  onClick={() => handleSwitchProduct(prevCategoryProduct)}
                  aria-label="Previous product in category"
                  title={
                    prevCategoryProduct
                      ? `Previous: ${prevCategoryProduct.title}`
                      : 'Previous product'
                  }
                  className="min-h-[36px] min-w-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors active:scale-95"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchProduct(nextCategoryProduct)}
                  aria-label="Next product in category"
                  title={
                    nextCategoryProduct
                      ? `Next: ${nextCategoryProduct.title}`
                      : 'Next product'
                  }
                  className="min-h-[36px] min-w-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors active:scale-95"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content (Swipe left/right to switch products in same category) */}
        <div
          ref={scrollContainerRef}
          onTouchStart={handleProductTouchStart}
          onTouchEnd={handleProductTouchEnd}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6"
        >
          {canSwitchCategoryProduct && (
            <div className="sm:hidden -mt-2 flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>← Swipe left / right for more in {product.category}</span>
              <span className="tabular-nums">
                {currentCatIndex + 1} of {sameCategoryProducts.length}
              </span>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-5 items-start">
            {/* Swipeable Multi-Image Gallery + Thumbnails */}
            <div className="space-y-2.5">
              <div
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                className="relative aspect-square sm:aspect-[4/3] w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-hidden select-none"
              >
                <ProductVisual
                  imageUrl={activeImage}
                  title={`${product.title} (${safeImgIdx + 1}/${images.length})`}
                  fit="contain"
                  className="w-full h-full"
                />

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrevImage}
                      aria-label="Previous image"
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-sm hover:bg-white dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextImage}
                      aria-label="Next image"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-sm hover:bg-white dark:hover:bg-slate-800"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-bold tabular-nums pointer-events-none">
                      {safeImgIdx + 1} / {images.length}
                    </span>
                  </>
                )}
              </div>

              {images.length > 1 && (
                <div
                  onTouchStart={(e) => e.stopPropagation()}
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
                >
                  {images.map((img, idx) => {
                    const active = idx === safeImgIdx;
                    return (
                      <button
                        key={`${img.slice(0, 32)}-${idx}`}
                        type="button"
                        onClick={() => setActiveImgIdx(idx)}
                        aria-label={`View photo ${idx + 1}`}
                        className={`w-14 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition-all bg-white dark:bg-slate-950 ${
                          active
                            ? 'border-rose-600 ring-2 ring-rose-600/20'
                            : 'border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <ProductVisual
                          imageUrl={img}
                          title={`${product.title} thumbnail ${idx + 1}`}
                          fit="contain"
                          className="w-full h-full"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Title + Meesho-style Heart & Share beside Title/Description + Price + Colors */}
            <div className="space-y-4">
              {/* Product Title Row with Wishlist & Share buttons right beside it */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                    {product.title}
                  </h2>
                  {summary.totalCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        reviewsSectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                        })
                      }
                      className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 hover:underline"
                    >
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-600 text-white font-bold text-[11px] tabular-nums">
                        <span>{summary.averageRating.toFixed(1)}</span>
                        <Star className="w-3 h-3 fill-current" />
                      </span>
                      <span className="font-medium tabular-nums">
                        {summary.totalCount}{' '}
                        {summary.totalCount === 1 ? 'Rating' : 'Ratings'} ·{' '}
                        {summary.reviewCount}{' '}
                        {summary.reviewCount === 1 ? 'Review' : 'Reviews'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Meesho-Style Wishlist & Share Buttons next to Title / Description */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    aria-label={
                      isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'
                    }
                    className={`min-h-[40px] min-w-[40px] rounded-xl border flex flex-col items-center justify-center transition-colors ${
                      isWishlisted
                        ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`}
                    />
                    <span className="text-[9px] font-semibold leading-none mt-0.5">
                      {isWishlisted ? 'Saved' : 'Save'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    aria-label={`Share ${product.title}`}
                    className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-700 dark:hover:text-blue-400 flex flex-col items-center justify-center transition-colors"
                  >
                    {copiedShare ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Share2 className="w-4 h-4" />
                    )}
                    <span className="text-[9px] font-semibold leading-none mt-0.5">
                      {copiedShare ? 'Copied' : 'Share'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Store Card First Pricing Breakdown */}
              {resolvedCardDiscount > 0 ? (
                <div className="space-y-1.5 tabular-nums">
                  {/* Primary Prominent Line: Store Card Final Price */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-none">
                      ₹{finalCardPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] sm:text-xs font-extrabold leading-tight whitespace-nowrap shadow-xs">
                      with Store Card • {resolvedCardDiscount}% Card Off
                    </span>
                  </div>

                  {/* Secondary Smaller Line: Regular Selling Price, Crossed MRP & Discount % */}
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    <span className="font-medium">
                      Selling Price: ₹{product.price.toLocaleString('en-IN')}
                    </span>
                    {product.mrp > product.price && (
                      <>
                        <span className="text-slate-400 line-through">
                          ₹{product.mrp.toLocaleString('en-IN')}
                        </span>
                        {line1DiscountPct > 0 && (
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {line1DiscountPct}% off
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums">
                  <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                    ₹{product.price.toLocaleString('en-IN')}
                  </span>
                  {product.mrp > product.price && (
                    <>
                      <span className="text-sm sm:text-base text-slate-400 line-through">
                        ₹{product.mrp.toLocaleString('en-IN')}
                      </span>
                      {line1DiscountPct > 0 && (
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                          {line1DiscountPct}% off
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Color Selection Variants */}
              {colors.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Select Color:{' '}
                    <span className="text-slate-900 dark:text-white font-bold">
                      {selectedColor}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {colors.map((color) => {
                      const active = selectedColor === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setSelectedColor(color)}
                          aria-pressed={active}
                          className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-all ${
                            active
                              ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 ring-1 ring-rose-600'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0 ${resolveColorDotClass(
                              color,
                            )}`}
                            aria-hidden="true"
                          />
                          <span>{color}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {product.category === 'Mobiles' && (
                <div className="p-3 rounded-2xl bg-emerald-700 text-white space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <BadgePercent className="w-4 h-4 shrink-0" />
                    <span>0% मोबाइल फाइनेंस सुविधा उपलब्ध है</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCheckEmi(product);
                    }}
                    className="w-full min-h-[36px] rounded-xl bg-white text-emerald-800 text-xs font-extrabold hover:bg-emerald-50 transition-colors"
                  >
                    Check EMI / Apply at Store
                  </button>
                </div>
              )}

              {/* Description */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Product Description
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {product.description}
                </p>
              </div>

              <DeliveryPincodeChecker
                compact
                pincodes={pincodes}
                settingsDeliveryPincodes={deliveryPincodes}
              />
            </div>
          </div>

          {populatedAttrs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              {populatedAttrs.map((f) => (
                <div
                  key={f.key}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {f.label}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
                    {product.attributes?.[f.key]}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2.5">
                Key Specifications
              </h3>
              <ul className="space-y-2">
                {product.specs.map((spec, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300"
                  >
                    <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <QrCodeCanvas
                value={`PROD:${product.id}`}
                size={88}
                label={`Product QR ${product.title}`}
              />
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  In-Store Product QR
                </div>
                <p>
                  Scan at Ravi Mobile &amp; Electronic counter to check live
                  availability and QR Card profit discount.
                </p>
              </div>
            </div>
          </div>

          {/* Meesho-Style Customer Ratings & Reviews Section */}
          <section
            ref={reviewsSectionRef}
            aria-label="Customer Ratings and Reviews"
            className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Product Ratings &amp; Reviews
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowReviewForm((prev) => !prev);
                  setReviewError('');
                  setReviewSuccess('');
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>{showReviewForm ? 'Close Form' : 'Write a Review'}</span>
              </button>
            </div>

            {/* Rating Summary + 5★ to 1★ Breakdown Bars */}
            <div className="grid sm:grid-cols-12 gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 items-center">
              <div className="sm:col-span-4 flex sm:flex-col items-center sm:items-start justify-between gap-2 sm:border-r sm:border-slate-200 sm:dark:border-slate-700 sm:pr-4">
                <div className="flex items-center gap-2">
                  <span className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {summary.totalCount > 0
                      ? summary.averageRating.toFixed(1)
                      : '0.0'}
                  </span>
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-600 text-white">
                    <Star className="w-4 h-4 fill-current" />
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {summary.totalCount}{' '}
                    {summary.totalCount === 1 ? 'Rating' : 'Ratings'}
                  </span>{' '}
                  &amp; {summary.reviewCount}{' '}
                  {summary.reviewCount === 1 ? 'Review' : 'Reviews'}
                </div>
              </div>

              <div className="sm:col-span-8 space-y-1.5">
                {([5, 4, 3, 2, 1] as const).map((starLevel) => {
                  const count = summary.breakdown[starLevel] || 0;
                  const pct =
                    summary.totalCount > 0
                      ? Math.round((count / summary.totalCount) * 100)
                      : 0;
                  const fillClass =
                    starLevel >= 4
                      ? 'fill-emerald-600'
                      : starLevel === 3
                        ? 'fill-amber-500'
                        : 'fill-rose-500';
                  return (
                    <div
                      key={starLevel}
                      className="flex items-center gap-2 text-xs tabular-nums"
                    >
                      <span className="w-8 font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-0.5 shrink-0">
                        <span>{starLevel}</span>
                        <Star className="w-3 h-3 fill-current text-amber-400" />
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <svg
                          viewBox="0 0 100 8"
                          preserveAspectRatio="none"
                          className="w-full h-full block"
                          aria-hidden="true"
                        >
                          <rect
                            x="0"
                            y="0"
                            width={pct}
                            height="8"
                            rx="4"
                            className={fillClass}
                          />
                        </svg>
                      </div>
                      <span className="w-8 text-right text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {reviewSuccess && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{reviewSuccess}</span>
              </div>
            )}

            {/* Write a Review Form */}
            {showReviewForm && (
              <form
                onSubmit={handleSubmitReview}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-blue-900 space-y-3"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Rate this Product &amp; Share Your Experience
                </div>

                {/* Clickable 1-5 Star Selector */}
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                      className={`p-1.5 rounded-lg transition-transform active:scale-95 ${
                        star <= reviewRating
                          ? 'text-amber-400'
                          : 'text-slate-300 dark:text-slate-700'
                      }`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= reviewRating ? 'fill-current' : ''
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {reviewRating} / 5 Stars
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={reviewName}
                    onChange={(e) => setReviewName(e.target.value)}
                    placeholder="Your Name (e.g. Amit Patel)"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={compressingPhotos || reviewPhotos.length >= 3}
                      onClick={() => reviewPhotoInputRef.current?.click()}
                      className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {compressingPhotos ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      <span>
                        Add Photos ({reviewPhotos.length}/3)
                      </span>
                    </button>
                    <input
                      ref={reviewPhotoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleReviewPhotoFiles}
                      className="hidden"
                    />
                  </div>
                </div>

                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Write your review (quality, battery, delivery experience, etc.)"
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />

                {reviewPhotos.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {reviewPhotos.map((photo, idx) => (
                      <div
                        key={`rev-photo-${idx}`}
                        className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <img
                          src={photo}
                          alt={`Review preview ${idx + 1}`}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-contain p-0.5"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setReviewPhotos((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          aria-label="Remove review photo"
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {reviewError && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {reviewError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReviewForm(false)}
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReview || compressingPhotos}
                    className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {submittingReview && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>
                      {submittingReview ? 'Publishing...' : 'Submit Review'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {/* Review Cards List */}
            {loadingReviews ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading customer reviews...</span>
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 p-5 text-center space-y-1">
                <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No reviews yet for this product
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Be the first customer to rate and review!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-white text-xs font-bold tabular-nums ${
                            rev.rating >= 4
                              ? 'bg-emerald-600'
                              : rev.rating === 3
                                ? 'bg-amber-500'
                                : 'bg-rose-600'
                          }`}
                        >
                          <span>{rev.rating}</span>
                          <Star className="w-3 h-3 fill-current" />
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {rev.customerName}
                        </span>
                        {rev.verifiedBuyer && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Verified Buyer</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {rev.comment}
                    </p>

                    {Array.isArray(rev.photos) && rev.photos.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        {rev.photos.map((photo, idx) => (
                          <button
                            key={`${rev.id}-p-${idx}`}
                            type="button"
                            onClick={() => setLightboxPhoto(photo)}
                            className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-blue-500 transition-colors"
                          >
                            <img
                              src={photo}
                              alt={`Customer review photo ${idx + 1}`}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-contain p-0.5"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Meesho-Style Similar Products Section (Same Category) */}
          {similarProducts.length > 0 && (
            <section
              aria-label="Similar Products"
              className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3.5"
            >
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Similar Products
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    इसी कैटेगरी ({product.category}) के अन्य प्रोडक्ट्स
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                  {similarProducts.length}{' '}
                  {similarProducts.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
                {similarProducts.map((sim) => (
                  <ProductCard
                    key={sim.id}
                    product={sim}
                    isWishlisted={wishlistIds.includes(sim.id)}
                    inCartQty={cartQuantities[sim.id] || 0}
                    cardDiscountPercent={resolvedCardDiscount}
                    ratingSummary={reviewSummaries?.[sim.id]}
                    onToggleWishlist={onToggleWishlist}
                    onAddToCart={onAddToCart}
                    onSelect={(chosen) => handleSwitchProduct(chosen)}
                    onCheckEmi={(chosen) => {
                      onClose();
                      onCheckEmi(chosen);
                    }}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Meesho-Style Sticky Split Bottom Action Bar */}
        <div className="shrink-0 sticky bottom-0 z-20 px-4 sm:px-6 py-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800">
          {!product.inStock ? (
            <button
              type="button"
              disabled
              className="w-full min-h-[46px] rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-sm font-bold flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Currently Out of Stock</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleAddClick}
                className="min-h-[46px] px-4 rounded-xl border-2 border-rose-600 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
              >
                {addedFeedback ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Added to Cart</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4 shrink-0" />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleBuyNowClick}
                className="min-h-[46px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.98]"
              >
                <Zap className="w-4 h-4 shrink-0 fill-current" />
                <span>Buy Now</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Review Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Review photo preview"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto}
            alt="Customer review photo"
            decoding="async"
            className="max-w-full max-h-[85vh] object-contain rounded-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
