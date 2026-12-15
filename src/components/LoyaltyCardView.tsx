import React, { useState } from 'react';
import QRCode from 'qrcode';
import {
  Award,
  Check,
  Copy,
  Download,
  Gift,
  Share2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';
import {
  DEFAULT_LOYALTY_TIERS,
  getLoyaltyTierInfo,
  type Customer,
  type LoyaltyTierConfig,
  type StoreSettings,
} from '../types.ts';
import { CustomerOtpAuthForm } from './CustomerOtpAuthForm.tsx';
import { QrCodeCanvas } from './QrCodeCanvas.tsx';
import { StoreLogo } from './StoreLogo.tsx';

interface LoyaltyCardViewProps {
  customer: Customer | null;
  language?: AppLanguage;
  logoUrl?: string;
  settings?: StoreSettings;
  loyaltyTiers?: LoyaltyTierConfig[];
  onLoginSuccess: (customer: Customer) => void;
}

const DEFAULT_STORE_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240">
  <defs>
    <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F97316" />
      <stop offset="48%" stop-color="#DC2626" />
      <stop offset="100%" stop-color="#1E3A8A" />
    </linearGradient>
    <linearGradient id="rm3d" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#EF4444" />
      <stop offset="60%" stop-color="#DC2626" />
      <stop offset="100%" stop-color="#991B1B" />
    </linearGradient>
    <path id="arch" d="M 16,60 A 44,44 0 1,1 104,60" />
  </defs>
  <circle cx="60" cy="60" r="59" fill="url(#ring)" />
  <circle cx="60" cy="60" r="52.5" fill="#FFFFFF" />
  <circle cx="60" cy="60" r="50" fill="none" stroke="#E2E8F0" stroke-width="0.6" />
  <text fill="#1E3A8A" font-size="7.5" font-weight="800" font-family="sans-serif">
    <textPath href="#arch" startOffset="50%" text-anchor="middle">रवि मोबाइल एण्ड इलेक्ट्रॉनिक</textPath>
  </text>
  <path d="M 27,63 C 23,44 39,30 62,31 C 79,32 91,42 93,57 C 87,43 74,36 58,36 C 39,36 28,48 31,64 Z" fill="#DC2626" opacity="0.92" />
  <path d="M 29,68 C 36,75 56,77 88,67 C 66,73 43,72 32,65 Z" fill="#F97316" />
  <text x="61.5" y="64.5" text-anchor="middle" fill="#7F1D1D" opacity="0.35" font-size="30" font-weight="900" font-family="sans-serif">RM</text>
  <text x="60" y="63" text-anchor="middle" fill="url(#rm3d)" stroke="#FFFFFF" stroke-width="0.9" font-size="30" font-weight="900" font-family="sans-serif">RM</text>
  <text x="60" y="81" text-anchor="middle" fill="#DC2626" font-size="9.8" font-weight="900" font-family="sans-serif">रवि गुप्ता</text>
  <g transform="translate(22, 87)">
    <circle cx="6.5" cy="6.5" r="6" fill="#16A34A" />
    <path d="M 4.5,4.1 C 4.2,4.1 4.0,4.5 4.0,5.0 C 4.0,6.8 5.8,8.7 7.6,8.7 C 8.1,8.7 8.5,8.5 8.5,8.2 L 8.5,7.3 C 8.5,7.1 8.3,7.0 8.1,7.0 L 7.2,6.8 C 7.0,6.8 6.9,6.9 6.8,7.0 L 6.4,7.4 C 5.8,7.1 5.4,6.7 5.1,6.1 L 5.5,5.7 C 5.6,5.6 5.7,5.5 5.7,5.3 L 5.5,4.4 C 5.5,4.2 5.4,4.1 5.2,4.1 Z" fill="#FFFFFF" />
    <text x="15" y="9.8" fill="#0F172A" font-size="9.5" font-weight="800" font-family="monospace">7999697974</text>
  </g>
</svg>`;

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

async function drawCircularStoreLogoOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  logoUrl?: string,
): Promise<void> {
  const effectiveLogoUrl = (logoUrl || '').trim() || '/store-logo.jpg';
  if (effectiveLogoUrl) {
    try {
      let img: HTMLImageElement;
      if (effectiveLogoUrl.startsWith('data:')) {
        img = await loadImageFromUrl(effectiveLogoUrl);
      } else {
        const resp = await fetch(effectiveLogoUrl);
        if (!resp.ok) throw new Error('Logo fetch failed');
        const blob = await resp.blob();
        const objUrl = URL.createObjectURL(blob);
        try {
          img = await loadImageFromUrl(objUrl);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      }
      // Outer gradient ring matching StoreLogo
      const ringGrad = ctx.createLinearGradient(
        cx - radius,
        cy - radius,
        cx + radius,
        cy + radius,
      );
      ringGrad.addColorStop(0, '#F97316');
      ringGrad.addColorStop(0.5, '#DC2626');
      ringGrad.addColorStop(1, '#1E3A8A');

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = ringGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, radius - 3.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.drawImage(
        img,
        cx - (radius - 3.5),
        cy - (radius - 3.5),
        (radius - 3.5) * 2,
        (radius - 3.5) * 2,
      );
      ctx.restore();
      return;
    } catch {
      // Fall through to exact default SVG circular emblem
    }
  }

  try {
    const svgBlob = new Blob([DEFAULT_STORE_LOGO_SVG], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const svgUrl = URL.createObjectURL(svgBlob);
    try {
      const svgImg = await loadImageFromUrl(svgUrl);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        svgImg,
        cx - radius,
        cy - radius,
        radius * 2,
        radius * 2,
      );
      ctx.restore();
      return;
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  } catch {
    // Canvas2D exact emblem fallback
    const ringGrad = ctx.createLinearGradient(
      cx - radius,
      cy - radius,
      cx + radius,
      cy + radius,
    );
    ringGrad.addColorStop(0, '#F97316');
    ringGrad.addColorStop(0.5, '#DC2626');
    ringGrad.addColorStop(1, '#1E3A8A');
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, radius - 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.fillStyle = '#1E3A8A';
    ctx.font = '800 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('रवि मोबाइल एण्ड इलेक्ट्रॉनिक', cx, cy - 22);

    ctx.fillStyle = '#DC2626';
    ctx.font = '900 28px sans-serif';
    ctx.fillText('RM', cx, cy + 5);

    ctx.font = '900 9px sans-serif';
    ctx.fillText('रवि गुप्ता', cx, cy + 20);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 8px monospace';
    ctx.fillText('7999697974', cx, cy + 32);
  }
}

export const LoyaltyCardView: React.FC<LoyaltyCardViewProps> = ({
  customer,
  language = 'en',
  logoUrl,
  settings,
  loyaltyTiers,
  onLoginSuccess,
}) => {
  const t = getTranslations(language);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const referralUrl = customer
    ? `https://ravi-mobile-electronic.pages.dev/?ref=${encodeURIComponent(
        customer.referralCode,
      )}`
    : '';

  const buildReferralShareMessage = () => {
    if (!customer) return '';
    const rewardLabel =
      settings?.referralRewardType === 'wallet'
        ? `₹${settings?.referralRewardFriend ?? 50} wallet bonus`
        : `${settings?.referralRewardFriend ?? 50} bonus points`;
    return `Join Ravi Mobile & Electronic (Pondi Kala, Beohari) and unlock 5%-25% QR Loyalty Profit + ${rewardLabel}! Use my referral code ${customer.referralCode} or register here: ${referralUrl}`;
  };

  const handleCopyId = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleCopyReferralLink = async () => {
    if (!customer) return;
    const text = buildReferralShareMessage();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Ignore
    }
  };

  const shareOnWhatsApp = () => {
    if (!customer) return;
    const text = buildReferralShareMessage();
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  const handleNativeShare = async () => {
    if (!customer) return;
    const text = buildReferralShareMessage();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Ravi Mobile & Electronic · Refer & Earn',
          text,
          url: referralUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyReferralLink();
  };

  const handleDownloadCardPng = async () => {
    if (!customer || downloading) return;
    setDownloading(true);
    try {
      const width = 1000;
      const height = 620;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Rich dark-navy to crimson gradient card background
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.55, '#1E3A8A');
      grad.addColorStop(1, '#9F1239');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, 36);
      ctx.fill();

      // Subtle golden border frame
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(14, 14, width - 28, height - 28, 28);
      ctx.stroke();

      // Exact Circular Store Logo on top-left (uploaded logo or default SVG emblem)
      await drawCircularStoreLogoOnCanvas(ctx, 88, 88, 44, logoUrl);

      // Store title & address
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 30px sans-serif';
      ctx.fillText('RAVI MOBILE & ELECTRONIC', 150, 78);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 18px sans-serif';
      ctx.fillText(
        'रवि मोबाइल एण्ड इलेक्ट्रॉनिक · Pondi Kala (Beohari) · 7999697974',
        150,
        110,
      );

      // Tier Badge top-right
      const activeTiers =
        loyaltyTiers && loyaltyTiers.length > 0
          ? loyaltyTiers
          : DEFAULT_LOYALTY_TIERS;
      const tierInfo = getLoyaltyTierInfo(customer.visitsCount ?? 0, activeTiers);
      const badgeText =
        customer.isActive === false
          ? 'CARD BLOCKED'
          : `${tierInfo.name.toUpperCase()} · ${customer.tierPercent}% OFF`;
      ctx.fillStyle = customer.isActive === false ? '#E11D48' : '#FACC15';
      ctx.beginPath();
      ctx.roundRect(width - 295, 52, 245, 52, 14);
      ctx.fill();
      ctx.fillStyle = customer.isActive === false ? '#FFFFFF' : '#0F172A';
      ctx.font = '800 19px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(badgeText, width - 172, 85);

      // Left Details
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 16px sans-serif';
      ctx.fillText('CARD HOLDER NAME', 56, 200);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 34px sans-serif';
      ctx.fillText(customer.name, 56, 244);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 22px monospace';
      ctx.fillText(`+91 ${customer.mobile}`, 56, 282);

      // QR ID & Wallet & Points grid
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 16px sans-serif';
      ctx.fillText('UNIQUE QR ID', 56, 355);
      ctx.fillStyle = '#FACC15';
      ctx.font = '800 38px monospace';
      ctx.fillText(customer.qrId, 56, 400);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 16px sans-serif';
      ctx.fillText('WALLET BALANCE', 330, 355);
      ctx.fillStyle = '#34D399';
      ctx.font = '800 34px monospace';
      ctx.fillText(`₹${(customer.walletBalance ?? 0).toLocaleString('en-IN')}`, 330, 400);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 16px sans-serif';
      ctx.fillText('REWARD POINTS', 56, 470);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 28px monospace';
      ctx.fillText(`${customer.points} pts`, 56, 508);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 16px sans-serif';
      ctx.fillText('REFERRAL CODE', 330, 470);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 28px monospace';
      ctx.fillText(customer.referralCode, 330, 508);

      // Right Scannable QR Box
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, customer.qrId, {
        width: 260,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(width - 336, 185, 286, 325, 24);
      ctx.fill();
      ctx.drawImage(qrCanvas, width - 323, 198, 260, 260);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCAN AT STORE COUNTER', width - 193, 490);

      // Footer strip
      ctx.textAlign = 'left';
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 16px sans-serif';
      ctx.fillText(
        'SBI Kiosk ke paas, Main Road, Pondi Kala (Beohari), Dist. Shahdol, MP',
        56,
        575,
      );

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `RaviMobile_Card_${customer.qrId}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  if (!customer) {
    return (
      <div className="max-w-lg mx-auto px-4 pt-6 pb-24">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5 shadow-xs">
          <div className="flex items-center gap-3">
            <StoreLogo logoUrl={logoUrl} sizeClass="w-12 h-12" />
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {t.card.getTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.card.getSubtitle}
              </p>
            </div>
          </div>

          <CustomerOtpAuthForm
            language={language}
            onLoginSuccess={onLoginSuccess}
          />
        </div>
      </div>
    );
  }

  const activeTiers =
    loyaltyTiers && loyaltyTiers.length > 0
      ? loyaltyTiers
      : DEFAULT_LOYALTY_TIERS;
  const visits = customer.visitsCount ?? 0;
  const savings = customer.totalSavings ?? 0;
  const walletBalance = customer.walletBalance ?? 0;
  const isCardBlocked = customer.isActive === false;
  const tierInfo = getLoyaltyTierInfo(visits, activeTiers);
  const effectiveDiscount = customer.tierPercent || tierInfo.percent;
  const progressPct =
    tierInfo.nextVisits === null
      ? 100
      : Math.min(
          100,
          Math.round(
            ((visits - tierInfo.minVisits) /
              Math.max(1, tierInfo.nextVisits - tierInfo.minVisits)) *
              100,
          ),
        );

  const refRewardLabel =
    settings?.referralRewardType === 'wallet'
      ? `₹${settings?.referralRewardReferrer ?? 100} Wallet Bonus`
      : `${settings?.referralRewardReferrer ?? 100} Points`;

  return (
    <div className="max-w-xl mx-auto px-4 pt-6 pb-24 space-y-6">
      <div className="text-center space-y-1">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {t.card.myCardTitle}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {t.card.myCardSub}
        </p>
      </div>

      {isCardBlocked && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 p-4 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200">
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">This Loyalty QR Card is Blocked</div>
            <p className="mt-0.5">
              Please contact Ravi Mobile &amp; Electronic (7999697974) to
              reactivate your card benefits.
            </p>
          </div>
        </div>
      )}

      {/* Physical-Style Digital Loyalty Card */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-rose-950 text-white p-6 shadow-xl border border-white/10">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <StoreLogo logoUrl={logoUrl} sizeClass="w-12 h-12" />
            <div>
              <div className="font-display text-sm font-bold tracking-wide">
                RAVI MOBILE &amp; ELECTRONIC
              </div>
              <div className="text-[11px] text-slate-300">
                Pondi Kala · Beohari · Shahdol
              </div>
            </div>
          </div>

          <div
            className={`px-3 py-1 rounded-lg text-xs font-extrabold tabular-nums ${
              isCardBlocked
                ? 'bg-rose-600 text-white'
                : 'bg-amber-500 text-slate-950'
            }`}
          >
            {isCardBlocked
              ? 'BLOCKED'
              : `${tierInfo.name} · ${effectiveDiscount}% OFF`}
          </div>
        </div>

        <div className="mt-6 grid sm:grid-cols-12 gap-5 items-center">
          <div className="sm:col-span-7 space-y-4">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Card Holder
              </div>
              <div className="text-lg font-bold text-white mt-0.5">
                {customer.name}
              </div>
              <div className="text-xs font-mono text-slate-300 tabular-nums">
                +91 {customer.mobile}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  QR ID
                </div>
                <div className="text-base font-mono font-bold text-amber-400">
                  {customer.qrId}
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Wallet
                </div>
                <div className="text-base font-mono font-bold text-emerald-400">
                  ₹{walletBalance.toLocaleString('en-IN')}
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Points
                </div>
                <div className="text-base font-mono font-bold text-white">
                  {customer.points}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyId(customer.qrId)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-white bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-lg transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {t.card.copied} {customer.qrId}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t.card.copyId}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownloadCardPng()}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-950 bg-[#FACC15] hover:bg-yellow-300 px-3.5 py-1.5 rounded-lg transition-colors shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {downloading ? t.card.downloading : t.card.downloadCard}
                </span>
              </button>
            </div>
          </div>

          <div className="sm:col-span-5 flex flex-col items-center">
            <QrCodeCanvas
              value={customer.qrId}
              size={140}
              label={`Loyalty Card QR ${customer.qrId}`}
            />
            <span className="mt-2 text-[11px] font-mono text-slate-300">
              {t.card.scanCounter}
            </span>
          </div>
        </div>
      </div>

      {/* Tiered Profit Progress, Wallet & Total Savings */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
            <TrendingUp className="w-4 h-4 text-rose-600" />
            <span>{t.card.tierSummary}</span>
          </div>
          <span className="text-xs font-mono font-bold text-blue-700 dark:text-blue-400 tabular-nums">
            {visits} {visits === 1 ? 'Visit' : 'Visits'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 tabular-nums">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.card.profitTier}
            </div>
            <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1">
              <Award className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{effectiveDiscount}%</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.card.walletBalance}
            </div>
            <div className="text-sm sm:text-base font-extrabold text-blue-700 dark:text-blue-400 mt-0.5 flex items-center gap-1">
              <Wallet className="w-4 h-4 shrink-0" />
              <span>₹{walletBalance.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t.card.qrSavings}
            </div>
            <div className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              ₹{savings.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Next Tier Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              {tierInfo.nextVisits !== null
                ? `${tierInfo.nextVisits - visits} more ${
                    tierInfo.nextVisits - visits === 1 ? 'purchase' : 'purchases'
                  } to unlock ${tierInfo.nextPercent}% discount`
                : 'Maximum 25% VIP Profit Tier Unlocked!'}
            </span>
            <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
              {progressPct}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-gradient-to-r from-rose-600 via-amber-500 to-blue-700 transition-all duration-300"
            />
          </div>
        </div>

        {/* 5% -> 25% Tier Ladder */}
        <div className="grid grid-cols-5 gap-1.5 pt-1 text-center tabular-nums">
          {activeTiers.slice(0, 5).map((t) => {
            const unlocked = effectiveDiscount >= t.percent;
            return (
              <div
                key={t.name}
                className={`py-2 px-1 rounded-xl border text-[10px] font-semibold ${
                  unlocked
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                <div className="font-bold text-xs">{t.percent}%</div>
                <div className="truncate">{t.name}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Refer & Earn Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="space-y-1">
          <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Gift className="w-4 h-4 text-rose-600" />
            <span>
              {t.card.referEarn} ({refRewardLabel})
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Referral Code:{' '}
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {customer.referralCode}
            </span>
          </p>
        </div>

        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-blue-700 dark:text-blue-400 break-all">
          {referralUrl}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyReferralLink()}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center justify-center gap-1.5"
          >
            {copiedRef ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied Link &amp; Message</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{t.profile.copyLink}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={shareOnWhatsApp}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            <span>{t.card.shareWhatsApp}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
        <span>{t.card.validNote}</span>
      </div>
    </div>
  );
};
