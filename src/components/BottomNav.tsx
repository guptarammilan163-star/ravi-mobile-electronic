import React from 'react';
import { CreditCard, Home, LayoutGrid, PackageCheck, QrCode } from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';

export type NavTab = 'home' | 'category' | 'qr-scan' | 'my-card' | 'my-order';

interface BottomNavProps {
  activeTab: NavTab;
  language?: AppLanguage;
  onChangeTab: (tab: NavTab) => void;
  activeOrderCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  language = 'en',
  onChangeTab,
  activeOrderCount,
}) => {
  const t = getTranslations(language);
  const itemClass = (isActive: boolean) =>
    `flex flex-col items-center justify-center min-h-[44px] py-1 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
      isActive
        ? 'text-rose-600 dark:text-rose-400 font-semibold'
        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
    }`;

  return (
    <nav
      aria-label="Primary Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe no-print"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-5 items-center h-16 px-1">
        <button
          type="button"
          onClick={() => onChangeTab('home')}
          className={itemClass(activeTab === 'home')}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] mt-1 whitespace-nowrap">
            {t.nav.home}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab('category')}
          className={itemClass(activeTab === 'category')}
        >
          <LayoutGrid className="w-5 h-5" />
          <span className="text-[10px] mt-1 whitespace-nowrap">
            {t.nav.category}
          </span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => onChangeTab('qr-scan')}
            aria-label="Open QR Scanner"
            className={`-mt-4 w-14 h-14 rounded-2xl flex flex-col items-center justify-center shadow-lg transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400 ${
              activeTab === 'qr-scan'
                ? 'bg-rose-600 text-white ring-4 ring-rose-600/20'
                : 'bg-gradient-to-br from-rose-600 to-blue-700 text-white'
            }`}
          >
            <QrCode className="w-6 h-6" />
            <span className="text-[9px] font-bold tracking-tight mt-0.5 whitespace-nowrap">
              {t.nav.qrScan}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onChangeTab('my-card')}
          className={itemClass(activeTab === 'my-card')}
        >
          <CreditCard className="w-5 h-5" />
          <span className="text-[10px] mt-1 whitespace-nowrap">
            {t.nav.myCard}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab('my-order')}
          className={`relative ${itemClass(activeTab === 'my-order')}`}
        >
          <PackageCheck className="w-5 h-5" />
          {activeOrderCount > 0 && (
            <span className="absolute top-1 right-3 sm:right-6 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-bold tabular-nums flex items-center justify-center">
              {activeOrderCount}
            </span>
          )}
          <span className="text-[10px] mt-1 whitespace-nowrap">
            {t.nav.myOrder}
          </span>
        </button>
      </div>
    </nav>
  );
};
