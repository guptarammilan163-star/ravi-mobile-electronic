import React from 'react';
import { Heart, ShoppingCart, Trash2, X } from 'lucide-react';
import {
  getProductColors,
  getProductImages,
  type Product,
} from '../types.ts';
import { ProductVisual } from './ProductVisual.tsx';

interface WishlistDrawerProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onRemove: (productId: string) => void;
  onAddToCart: (product: Product, selectedColor?: string) => void;
}

export const WishlistDrawer: React.FC<WishlistDrawerProps> = ({
  open,
  products,
  onClose,
  onRemove,
  onAddToCart,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Wishlist"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-950 h-full flex flex-col border-l border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-rose-600 fill-current" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Wishlist ({products.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Wishlist"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {products.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Heart className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="font-semibold text-slate-900 dark:text-white">
                No saved items yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap the heart icon on any product to save it for later.
              </p>
            </div>
          ) : (
            products.map((product) => {
              const defaultColor = getProductColors(product)[0];
              return (
                <div
                  key={product.id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <ProductVisual
                    imageUrl={getProductImages(product)[0]}
                    title={product.title}
                    fit="contain"
                    className="w-16 h-16 rounded-xl shrink-0 border border-slate-200 dark:border-slate-800"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                      {product.title}
                    </div>
                    <div className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-200 mt-0.5">
                      ₹{product.price.toLocaleString('en-IN')}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onAddToCart(product, defaultColor);
                        onRemove(product.id);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Move to Cart</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(product.id)}
                    aria-label="Remove from wishlist"
                    className="p-2 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
