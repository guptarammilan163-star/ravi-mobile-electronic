import React, { useState } from 'react';
import { FileText, MapPin, Phone, ShieldCheck, X } from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';

interface PoliciesModalProps {
  open: boolean;
  language?: AppLanguage;
  onClose: () => void;
}

type PolicyTab = 'return' | 'privacy' | 'terms' | 'grievance';

export const PoliciesModal: React.FC<PoliciesModalProps> = ({
  open,
  language = 'en',
  onClose,
}) => {
  const [tab, setTab] = useState<PolicyTab>('return');

  if (!open) return null;
  const t = getTranslations(language);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Store Legal Policies"
    >
      <div className="w-full max-w-2xl max-h-[88vh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {t.policies.modalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Legal Policies"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-slate-200 dark:border-slate-800 pb-3">
          {(
            [
              { id: 'return', label: t.policies.returnTab },
              { id: 'privacy', label: t.policies.privacyTab },
              { id: 'terms', label: t.policies.termsTab },
              { id: 'grievance', label: t.policies.grievanceTab },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === item.id
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {tab === 'return' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-rose-600" />
                <span>{t.policies.returnHeading}</span>
              </h3>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  Replacement is applicable <strong>only for manufacturing defects</strong>{' '}
                  reported within <strong>48 hours (2 days)</strong> of delivery
                  or in-store purchase.
                </li>
                <li>
                  The product must be returned with its{' '}
                  <strong>original packaging box</strong>, invoice/order ID, and
                  all included accessories/manuals intact.
                </li>
                <li>
                  Items with <strong>physical damage, broken screens, burn marks,
                  or water/liquid damage</strong> are strictly ineligible for
                  return or replacement.
                </li>
                <li>
                  For brand-warranty smartphones and solar equipment, authorized
                  service center terms apply after the initial 48-hour window.
                </li>
              </ul>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.policies.privacyHeading}
              </h3>
              <p>
                Ravi Mobile &amp; Electronic collects only essential customer
                information—your Name, 10-digit Mobile Number, Delivery Address,
                and Pincode—to fulfill orders, generate your Unique Loyalty QR
                ID (e.g., RME-1001), and track delivery status.
              </p>
              <p>
                We never sell or share customer contact numbers with external
                marketing agencies. Referral codes and loyalty points are used
                exclusively for discounts at Ravi Mobile &amp; Electronic.
              </p>
            </div>
          )}

          {tab === 'terms' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.policies.termsHeading}
              </h3>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  Local doorstep delivery is strictly governed by active service
                  pincodes configured by the store (currently Pondi Kala /
                  Beohari and nearby serviceable Shahdol/Umaria areas).
                </li>
                <li>
                  Loyalty QR Card discounts range between <strong>5% and 25%</strong>{' '}
                  depending on your loyalty tier and product settings.
                </li>
                <li>
                  Cash on Delivery (COD) and UPI QR payments are accepted upon
                  verification of delivery availability.
                </li>
              </ul>
            </div>
          )}

          {tab === 'grievance' && (
            <div className="space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.policies.grievanceHeading}
              </h3>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Ravendra Gupta (Ravi)
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Designated Grievance Officer · Mobile:{' '}
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        7999697974
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-blue-700 dark:text-blue-400 mt-0.5 shrink-0" />
                  <div className="text-xs sm:text-sm">
                    Ravi Mobile and Electronic, SBI Kiosk ke paas, Main Road,
                    Pondi Kala (Near Beohari), Dist. Shahdol, Madhya Pradesh
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
