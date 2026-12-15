import React, { useRef } from 'react';
import { Heart, Moon, ShoppingCart, Sun, User } from 'lucide-react';
import { StoreLogo } from './StoreLogo.tsx';

interface HeaderProps {
  darkMode: boolean;
  logoUrl?: string;
  onToggleDarkMode: () => void;
  wishlistCount: number;
  cartCount: number;
  onOpenProfile: () => void;
  onOpenWishlist: () => void;
  onOpenCart: () => void;
  onLogoClick: () => void;
  onSecretAdminTrigger: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  darkMode,
  logoUrl,
  onToggleDarkMode,
  wishlistCount,
  cartCount,
  onOpenProfile,
  onOpenWishlist,
  onOpenCart,
  onLogoClick,
  onSecretAdminTrigger,
}) => {
  const tapTimestampsRef = useRef<number[]>([]);

  const handleBrandTap = () => {
    onLogoClick();
    const now = Date.now();
    const prevTaps = tapTimestampsRef.current;
    const lastTap = prevTaps[prevTaps.length - 1];

    const continuousTaps =
      lastTap !== undefined && now - lastTap > 1500
        ? [now]
        : [...prevTaps, now].filter((timestamp) => now - timestamp <= 6000);

    if (continuousTaps.length >= 15) {
      tapTimestampsRef.current = [];
      onSecretAdminTrigger();
    } else {
      tapTimestampsRef.current = continuousTaps;
    }
  };

  return (
    <header className="sticky top-0 z-40 h-14 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto h-full px-2 sm:px-5 flex items-center justify-between gap-2">
        {/* Far Left: Profile Icon + Circular Store Logo */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open Profile & Menu"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <User className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleBrandTap}
            aria-label="Ravi Mobile & Electronic Home"
            className="rounded-full shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <StoreLogo logoUrl={logoUrl} sizeClass="w-10 h-10" />
          </button>
        </div>

        {/* Center: Equal-Size Two-Line Red & Blue Store Title */}
        <button
          type="button"
          onClick={handleBrandTap}
          className="flex flex-col items-center justify-center min-w-0 px-0.5 text-center bg-transparent focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
        >
          <span className="font-display text-xs sm:text-base font-black tracking-tight leading-[1.08] whitespace-nowrap">
            <span className="text-[#DC2626]">RAVI </span>
            <span className="text-[#2563EB]">MOBILE</span>
          </span>
          <span className="font-display text-xs sm:text-base font-black tracking-tight leading-[1.08] whitespace-nowrap">
            <span className="text-[#DC2626]">&amp; </span>
            <span className="brand-split-gradient">ELECTRONIC</span>
          </span>
        </button>

        {/* Right Side (exact order): 1. Moon/Sun, 2. Heart, 3. Shopping Cart */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Night Mode'}
            className="min-h-[44px] min-w-[40px] sm:min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onOpenWishlist}
            aria-label="Open Wishlist"
            className="relative min-h-[44px] min-w-[40px] sm:min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Heart className="w-5 h-5" />
            {wishlistCount > 0 && (
              <span className="absolute top-1.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {wishlistCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Open Shopping Cart"
            className="relative min-h-[44px] min-w-[40px] sm:min-w-[44px] rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <ShoppingCart className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute top-1.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-700 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
