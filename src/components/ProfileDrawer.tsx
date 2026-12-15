import React, { useState } from 'react';
import {
  Copy,
  Check,
  Gift,
  Globe,
  LogOut,
  Share2,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';
import type { Customer, StoreSettings } from '../types.ts';
import { CustomerOtpAuthForm } from './CustomerOtpAuthForm.tsx';
import { PWAInstallMenuButton } from './PWAInstallPrompt.tsx';
import { StoreLogo } from './StoreLogo.tsx';

interface ProfileDrawerProps {
  open: boolean;
  customer: Customer | null;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  logoUrl?: string;
  settings?: StoreSettings;
  onClose: () => void;
  onLoginCustomer: (customer: Customer) => void;
  onLogoutCustomer: () => void;
  onOpenPolicies: () => void;
}

const LANGUAGE_OPTIONS: { id: AppLanguage; label: string; sub: string }[] = [
  { id: 'hi', label: 'हिंदी', sub: 'Hindi' },
  { id: 'en', label: 'English', sub: 'English' },
  { id: 'hinglish', label: 'Hinglish', sub: 'Mix' },
];

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  open,
  customer,
  language,
  onChangeLanguage,
  logoUrl,
  settings,
  onClose,
  onLoginCustomer,
  onLogoutCustomer,
  onOpenPolicies,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;
  const t = getTranslations(language);

  const referralUrl = customer
    ? `https://ravi-mobile-electronic.pages.dev/?ref=${encodeURIComponent(
        customer.referralCode,
      )}`
    : '';

  const buildReferralShareMessage = () => {
    if (!customer) return '';
    return `Shop Mobiles, Accessories & Solar at Ravi Mobile & Electronic (Pondi Kala, Beohari) and get 5%-25% QR discount! Use my referral code ${customer.referralCode} or register here: ${referralUrl}`;
  };

  const handleCopyReferral = async () => {
    if (!customer) return;
    const shareText = buildReferralShareMessage();
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleWhatsAppShare = () => {
    if (!customer) return;
    const shareText = buildReferralShareMessage();
    window.open(
      `https://wa.me/?text=${encodeURIComponent(shareText)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  const handleNativeShare = async () => {
    if (!customer) return;
    const shareText = buildReferralShareMessage();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Ravi Mobile & Electronic · Refer & Earn',
          text: shareText,
          url: referralUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported -> fallback to copy
      }
    }
    await handleCopyReferral();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-label="Profile and Account Menu"
    >
      <div className="w-full max-w-sm bg-white dark:bg-slate-950 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <StoreLogo logoUrl={logoUrl} sizeClass="w-10 h-10" />
            <div>
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {t.profile.title}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Ravi Mobile &amp; Electronic
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Profile Drawer"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 3-Way Language Switcher: हिंदी | English | Hinglish */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <Globe className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>{t.profile.languageTitle}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeLanguage(opt.id)}
                    className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-bold transition-colors border text-center ${
                      active
                        ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-600'
                    }`}
                  >
                    <div>{opt.label}</div>
                    <div
                      className={`text-[10px] font-medium ${
                        active
                          ? 'text-white/85'
                          : 'text-slate-400 dark:text-slate-400'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {customer ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {customer.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onLogoutCustomer}
                    className="text-xs text-rose-600 font-semibold inline-flex items-center gap-1"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.profile.signOut}</span>
                  </button>
                </div>
                <div className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                  +91 {customer.mobile}
                  {customer.username ? ` · @${customer.username}` : ''} · QR ID:{' '}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {customer.qrId}
                  </span>
                </div>
                {customer.address && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {customer.address}
                  </div>
                )}
                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                  Tier: {customer.tierPercent}% Profit · ₹
                  {(customer.walletBalance ?? 0).toLocaleString('en-IN')} Wallet ·{' '}
                  {customer.points} Points
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Gift className="w-4 h-4 text-rose-600" />
                  <span>{t.profile.referEarn}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Share your code{' '}
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {customer.referralCode}
                  </span>{' '}
                  with friends in Pondi Kala &amp; Beohari to earn{' '}
                  {settings?.referralRewardType === 'wallet'
                    ? `₹${settings?.referralRewardReferrer ?? 100} wallet bonus`
                    : `${settings?.referralRewardReferrer ?? 100} bonus points`}{' '}
                  per referral.
                </p>
                <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-blue-700 dark:text-blue-400 break-all">
                  {referralUrl}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyReferral()}
                    className="h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleWhatsAppShare}
                    className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="h-10 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <div className="font-semibold text-sm text-slate-900 dark:text-white">
                  {t.profile.loginRegister}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.profile.loginSub}
                </p>
              </div>
              <CustomerOtpAuthForm
                language={language}
                compact
                onLoginSuccess={onLoginCustomer}
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.profile.policiesSupport}
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPolicies();
              }}
              className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600 text-left flex items-center justify-between transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    {t.profile.policiesTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.profile.policiesSub}
                  </div>
                </div>
              </div>
            </button>
            <PWAInstallMenuButton language={language} logoUrl={logoUrl} />
          </div>
        </div>
      </div>
    </div>
  );
};
