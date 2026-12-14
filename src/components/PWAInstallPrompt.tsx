import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import type { AppLanguage } from '../lib/i18n.ts';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall.ts';

interface GuideModalProps {
  open: boolean;
  isIOS: boolean;
  language: AppLanguage;
  onClose: () => void;
}

const InstallGuideModal: React.FC<GuideModalProps> = ({
  open,
  isIOS,
  language,
  onClose,
}) => {
  if (!open) return null;

  const isHindi = language === 'hi';
  const isHinglish = language === 'hinglish';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Install Ravi Mobile App Guide"
    >
      <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Ravi Mobile & Electronic App Icon"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl shrink-0 border border-slate-200 dark:border-slate-700"
            />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {isIOS
                  ? isHindi
                    ? 'iPhone / iPad पर ऐप इंस्टॉल करें'
                    : 'Install on iPhone & iPad'
                  : isHindi
                    ? 'फ़ोन होम स्क्रीन पर ऐप जोड़ें'
                    : 'Add Ravi Mobile to Home Screen'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ravi Mobile &amp; Electronic
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
            <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <Share className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>
                {isHindi
                  ? '1. नीचे Safari टूलबार में Share आइकन पर टैप करें।'
                  : isHinglish
                    ? '1. Neeche Safari bar me Share button par tap karein.'
                    : '1. Tap the Share button in Safari toolbar at the bottom.'}
              </span>
            </li>
            <li className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <PlusSquare className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>
                {isHindi
                  ? '2. नीचे स्क्रॉल करके "Add to Home Screen" चुनें और Add दबाएं।'
                  : isHinglish
                    ? '2. Scroll karein aur "Add to Home Screen" par tap karke Add karein.'
                    : '2. Scroll down and tap "Add to Home Screen", then tap Add.'}
              </span>
            </li>
          </ol>
        ) : (
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isHindi
              ? 'अपने ब्राउज़र मेनू (⋮) को खोलें और "Install app" या "Add to Home screen" चुनें।'
              : isHinglish
                ? 'Browser menu (⋮) kholkar "Install app" ya "Add to Home screen" select karein.'
                : 'Open your browser menu (⋮) or address bar install icon and select "Install app" or "Add to Home screen".'}
          </p>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
        >
          {isHindi ? 'ठीक है' : 'Got it'}
        </button>
      </div>
    </div>
  );
};

interface PWAInstallBannerProps {
  language?: AppLanguage;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  language = 'en',
}) => {
  const { isInstallable, isInstalled, isIOS, isDismissed, install, dismiss } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled || isDismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable' && isIOS) {
        setShowGuideModal(true);
      }
      return;
    }
    if (isIOS) {
      setShowGuideModal(true);
    }
  };

  const title =
    language === 'hi'
      ? 'रवि मोबाइल ऐप इंस्टॉल करें'
      : language === 'hinglish'
        ? 'Ravi Mobile App Install Karein'
        : 'Install Ravi Mobile App';

  const subtitle =
    language === 'hi'
      ? 'होम स्क्रीन आइकन · तेज़ शॉपिंग और QR कार्ड'
      : language === 'hinglish'
        ? 'Home screen icon · Fast shopping & QR card access'
        : 'Home screen shortcut · Fast shopping & QR card access';

  const ctaLabel =
    language === 'hi'
      ? 'इंस्टॉल करें'
      : language === 'hinglish'
        ? 'Install App'
        : 'Install App';

  return (
    <>
      <section
        aria-label="Install App Prompt"
        className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-2.5 no-print"
      >
        <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Ravi Mobile & Electronic App Icon"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl shrink-0 border border-slate-200 dark:border-slate-700 bg-rose-600"
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {title}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="min-h-[44px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all shadow-xs"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{ctaLabel}</span>
            </button>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss install banner"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      <InstallGuideModal
        open={showGuideModal}
        isIOS={isIOS}
        language={language}
        onClose={() => setShowGuideModal(false)}
      />
    </>
  );
};

interface PWAInstallMenuButtonProps {
  language?: AppLanguage;
}

export const PWAInstallMenuButton: React.FC<PWAInstallMenuButtonProps> = ({
  language = 'en',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome !== 'unavailable') return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleTrigger()}
        className="w-full p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 hover:border-rose-500 text-left flex items-center justify-between transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Smartphone className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
              {language === 'hi'
                ? 'फ़ोन में ऐप इंस्टॉल करें'
                : 'Install Ravi Mobile App'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isIOS
                ? 'Safari · Add to Home Screen'
                : 'One-tap home screen app icon'}
            </div>
          </div>
        </div>
        <Download className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
      </button>

      <InstallGuideModal
        open={showGuideModal}
        isIOS={isIOS}
        language={language}
        onClose={() => setShowGuideModal(false)}
      />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-3 z-40 flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg no-print"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Cached view active</span>
    </div>
  );
};
