import React, { useState } from 'react';
import { BadgePercent, CheckCircle2, MessageCircle, X } from 'lucide-react';
import type { Product } from '../types.ts';

interface MobileFinanceModalProps {
  open: boolean;
  product: Product | null;
  onClose: () => void;
}

export const MobileFinanceModal: React.FC<MobileFinanceModalProps> = ({
  open,
  product,
  onClose,
}) => {
  const [customPrice, setCustomPrice] = useState(
    product ? String(product.price) : '13999',
  );
  const [months, setMonths] = useState<3 | 6 | 9 | 12>(6);
  const [downPaymentPct, setDownPaymentPct] = useState<20 | 30 | 0>(20);

  React.useEffect(() => {
    if (product) {
      setCustomPrice(String(product.price));
    }
  }, [product]);

  if (!open) return null;

  const total = Math.max(1000, Number(customPrice) || 13999);
  const downPayment = Math.round((total * downPaymentPct) / 100);
  const financeAmount = Math.max(0, total - downPayment);
  const monthlyEmi = Math.round(financeAmount / months);

  const waMessage = `Namaste Ravi Mobile & Electronic! Mujhe ${
    product ? `"${product.title}" (₹${total})` : `₹${total} ke Mobile`
  } ke liye 0% Mobile Finance (${months} Months, ₹${monthlyEmi}/mo) check karna hai.`;

  const waUrl = `https://wa.me/917999697974?text=${encodeURIComponent(
    waMessage,
  )}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="0% Mobile Finance EMI Check"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-emerald-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BadgePercent className="w-5 h-5" />
            <div>
              <h2 className="font-display text-base font-bold leading-tight">
                0% मोबाइल फाइनेंस सुविधा उपलब्ध है
              </h2>
              <p className="text-[11px] text-emerald-100">
                Easy In-Store Smartphone EMI · Zero Extra Interest
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close EMI Checker"
            className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {product && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              Selected Phone: {product.title}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Mobile Price (₹)
            </label>
            <input
              type="number"
              min={1000}
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                EMI Tenure (0% Interest)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {([3, 6, 9, 12] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMonths(m)}
                    className={`h-9 rounded-lg text-xs font-semibold border ${
                      months === m
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m} Mo
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Down Payment
              </label>
              <div className="grid grid-cols-3 gap-1">
                {([0, 20, 30] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDownPaymentPct(pct)}
                    className={`h-9 rounded-lg text-xs font-semibold border ${
                      downPaymentPct === pct
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 space-y-2 tabular-nums">
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Down Payment ({downPaymentPct}%)</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                ₹{downPayment.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Interest Rate</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                0% Easy EMI
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-baseline justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Estimated Monthly EMI
              </span>
              <span className="text-xl font-extrabold font-mono text-emerald-700 dark:text-emerald-400">
                ₹{monthlyEmi.toLocaleString('en-IN')}/mo
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Carry Aadhaar Card, PAN Card &amp; 1 Passport Photo to Ravi Mobile
              &amp; Electronic, Pondi Kala for fast approval.
            </span>
          </div>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Apply at Store / WhatsApp (7999697974)</span>
          </a>
        </div>
      </div>
    </div>
  );
};
