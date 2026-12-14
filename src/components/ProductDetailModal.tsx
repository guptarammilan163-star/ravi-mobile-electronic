import React from 'react';
import {
  BadgePercent,
  CheckCircle2,
  Heart,
  ShoppingCart,
  X,
} from 'lucide-react';
import { getCategoryAttributeFields, type Product } from '../types.ts';
import { ProductVisual } from './ProductVisual.tsx';
import { QrCodeCanvas } from './QrCodeCanvas.tsx';

interface ProductDetailModalProps {
  product: Product | null;
  isWishlisted: boolean;
  onClose: () => void;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (product: Product) => void;
  onCheckEmi: (product: Product) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  isWishlisted,
  onClose,
  onToggleWishlist,
  onAddToCart,
  onCheckEmi,
}) => {
  if (!product) return null;

  const qrMemberPrice = Math.round(
    product.price * (1 - product.qrDiscountPercent / 100),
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
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {product.category} · {product.subcategory}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          <div className="grid sm:grid-cols-2 gap-5 items-start">
            <ProductVisual
              imageUrl={product.imageUrl}
              title={product.title}
              className="aspect-[4/3] w-full rounded-2xl border border-slate-200 dark:border-slate-800"
            />

            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white leading-snug">
                {product.title}
              </h2>

              <div className="space-y-1 tabular-nums">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    ₹{product.price.toLocaleString('en-IN')}
                  </span>
                  {product.mrp > product.price && (
                    <span className="text-sm text-slate-400 line-through">
                      ₹{product.mrp.toLocaleString('en-IN')}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {product.discountPercent}% off
                  </span>
                </div>
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  QR Card Price: ₹{qrMemberPrice.toLocaleString('en-IN')} (5%–25%
                  Tiered Loyalty Profit)
                </p>
              </div>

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

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {product.description}
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onAddToCart(product);
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Add to Cart</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label="Toggle Wishlist"
                  className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors ${
                    isWishlisted
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Heart
                    className={`w-5 h-5 ${isWishlisted ? 'fill-current' : ''}`}
                  />
                </button>
              </div>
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
        </div>
      </div>
    </div>
  );
};
