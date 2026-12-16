import React, { useState } from 'react';
import { Check, Heart, Share2, ShoppingCart, Star } from 'lucide-react';
import { shareProduct } from '../lib/product-share.ts';
import {
  getProductColors,
  getProductImages,
  type Product,
  type ProductRatingSummary,
} from '../types.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  inCartQty: number;
  ratingSummary?: ProductRatingSummary;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, selectedColor?: string) => void;
  onSelect: (product: Product) => void;
  onCheckEmi?: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isWishlisted,
  inCartQty,
  ratingSummary,
  onToggleWishlist,
  onAddToCart,
  onSelect,
  onCheckEmi,
}) => {
  const isMobile = product.category === 'Mobiles';
  const [copiedShare, setCopiedShare] = useState(false);
  const coverImage = getProductImages(product)[0];
  const defaultColor = getProductColors(product)[0];

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const result = await shareProduct(product);
    if (result === 'copied') {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1800);
    }
  };

  return (
    <article className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden flex flex-col transition-shadow duration-200 hover:shadow-md">
      <div className="relative aspect-square w-full overflow-hidden bg-white dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="w-full h-full text-left block focus-visible:outline-2 focus-visible:outline-blue-600"
          aria-label={`View details for ${product.title}`}
        >
          <ProductVisual
            imageUrl={coverImage}
            title={product.title}
            fit="contain"
            className="w-full h-full"
          />
        </button>

        {product.qrDiscountPercent > 0 && (
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold leading-tight shadow-xs tabular-nums pointer-events-none">
            {product.qrDiscountPercent}% OFF
          </span>
        )}

        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => void handleShare(e)}
            aria-label={`Share ${product.title}`}
            className="w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md border bg-white/90 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
          >
            {copiedShare ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleWishlist(product.id)}
            aria-label={
              isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'
            }
            className={`w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
              isWishlisted
                ? 'bg-rose-600 border-rose-600 text-white'
                : 'bg-white/90 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      <div className="p-2.5 sm:p-3 flex flex-col flex-1 justify-between gap-2">
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left text-xs sm:text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 line-clamp-2 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
          >
            {product.title}
          </button>

          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
            <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              ₹{product.price.toLocaleString('en-IN')}
            </span>
            {product.mrp > product.price && (
              <span className="text-[11px] text-slate-400 line-through">
                ₹{product.mrp.toLocaleString('en-IN')}
              </span>
            )}
            {ratingSummary && ratingSummary.totalCount > 0 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold leading-none">
                <span>{ratingSummary.averageRating.toFixed(1)}</span>
                <Star className="w-2.5 h-2.5 fill-current" />
                <span className="text-emerald-100 font-normal">
                  ({ratingSummary.totalCount})
                </span>
              </span>
            )}
            {isMobile &&
              (onCheckEmi ? (
                <button
                  type="button"
                  onClick={() => onCheckEmi(product)}
                  className="px-1.5 py-0.5 rounded bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-600/25 text-[10px] font-extrabold leading-none whitespace-nowrap hover:bg-emerald-600/25 transition-colors"
                >
                  0% EMI
                </button>
              ) : (
                <span className="px-1.5 py-0.5 rounded bg-emerald-600/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-600/25 text-[10px] font-extrabold leading-none whitespace-nowrap">
                  0% EMI
                </span>
              ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAddToCart(product, defaultColor)}
          disabled={!product.inStock}
          className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98] disabled:opacity-50 ${
            inCartQty > 0
              ? 'bg-blue-700 text-white hover:bg-blue-800'
              : 'bg-rose-600 text-white hover:bg-rose-700'
          }`}
        >
          {!product.inStock ? (
            <span>Out of Stock</span>
          ) : inCartQty > 0 ? (
            <>
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>In Cart ({inCartQty})</span>
            </>
          ) : (
            <>
              <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
              <span>Add to Cart</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
};

