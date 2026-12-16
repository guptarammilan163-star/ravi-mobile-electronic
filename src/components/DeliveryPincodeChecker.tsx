import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, MapPin, Truck } from 'lucide-react';
import {
  DEFAULT_DELIVERY_PINCODE_CODES,
  DEFAULT_ESTIMATED_DELIVERY_TIME,
  findServiceablePincode,
  formatDeliveryAvailableMessage,
  mergeWithDefaultServicePincodes,
  normalizePincode,
  type ServicePincode,
  type ServicePincodeRule,
} from '../types.ts';

interface DeliveryPincodeCheckerProps {
  pincodes: ServicePincode[];
  settingsDeliveryPincodes?: Array<string | ServicePincodeRule>;
  compact?: boolean;
  onVerifiedChange?: (pin: string, servicePin: ServicePincode | null) => void;
}

const CHECKED_PIN_STORAGE_KEY = 'rme_checked_pincode';

export const DeliveryPincodeChecker: React.FC<DeliveryPincodeCheckerProps> = ({
  pincodes,
  settingsDeliveryPincodes,
  compact = false,
  onVerifiedChange,
}) => {
  const [pinInput, setPinInput] = useState<string>(() => {
    try {
      const saved = normalizePincode(
        localStorage.getItem(CHECKED_PIN_STORAGE_KEY),
      );
      return /^\d{6}$/.test(saved) ? saved : '484774';
    } catch {
      return '484774';
    }
  });

  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<{
    checked: boolean;
    available: boolean;
    message: string;
    servicePin: ServicePincode | null;
  }>({
    checked: false,
    available: false,
    message: '',
    servicePin: null,
  });

  const activeQuickPins = useMemo(() => {
    const merged = mergeWithDefaultServicePincodes(
      pincodes,
      settingsDeliveryPincodes,
    ).filter((p) => p.isActive);
    const list = merged.map((p) => normalizePincode(p.pincode));
    for (const def of DEFAULT_DELIVERY_PINCODE_CODES) {
      const existing = pincodes.find(
        (p) => normalizePincode(p.pincode) === def,
      );
      if (!existing && !list.includes(def)) {
        list.push(def);
      }
    }
    return list.slice(0, 6);
  }, [pincodes, settingsDeliveryPincodes]);

  const verifyPin = useCallback(
    async (rawPin: string) => {
      const cleanPin = normalizePincode(rawPin);
      if (!/^\d{6}$/.test(cleanPin)) {
        setStatus({
          checked: true,
          available: false,
          message: 'Please enter a valid 6-digit PIN code (e.g. 484774).',
          servicePin: null,
        });
        onVerifiedChange?.(cleanPin, null);
        return;
      }

      try {
        localStorage.setItem(CHECKED_PIN_STORAGE_KEY, cleanPin);
      } catch {
        // ignore
      }

      const localMatch = findServiceablePincode(
        cleanPin,
        pincodes,
        settingsDeliveryPincodes,
      );

      if (localMatch) {
        const msg = formatDeliveryAvailableMessage(localMatch);
        setStatus({
          checked: true,
          available: true,
          message: msg,
          servicePin: localMatch,
        });
        onVerifiedChange?.(cleanPin, localMatch);
      }

      setChecking(true);
      try {
        const res = await fetch(
          `/api/pincodes/check?pincode=${encodeURIComponent(cleanPin)}`,
        );
        if (!res.ok) {
          if (!localMatch) {
            setStatus({
              checked: true,
              available: false,
              message:
                'Abhi delivery sirf local area (Jaisinghnagar / Beohari / Bansagar - 484774, 484665, 484771) me uplabdh hai.',
              servicePin: null,
            });
            onVerifiedChange?.(cleanPin, null);
          }
          return;
        }
        const data = await res.json();
        const isAvailable = Boolean(data.available ?? data.serviceable);
        if (isAvailable && data.pincode) {
          const normalizedPinObj: ServicePincode = {
            ...data.pincode,
            pincode: normalizePincode(data.pincode.pincode || cleanPin),
          };
          setStatus({
            checked: true,
            available: true,
            message:
              typeof data.message === 'string' && data.message.trim()
                ? data.message
                : formatDeliveryAvailableMessage(normalizedPinObj),
            servicePin: normalizedPinObj,
          });
          onVerifiedChange?.(cleanPin, normalizedPinObj);
        } else {
          setStatus({
            checked: true,
            available: false,
            message:
              data.message ||
              'Abhi delivery sirf local area (Jaisinghnagar / Beohari / Bansagar - 484774, 484665, 484771) me uplabdh hai.',
            servicePin: null,
          });
          onVerifiedChange?.(cleanPin, null);
        }
      } catch {
        if (!localMatch) {
          setStatus({
            checked: true,
            available: false,
            message: 'Could not verify PIN code right now.',
            servicePin: null,
          });
          onVerifiedChange?.(cleanPin, null);
        }
      } finally {
        setChecking(false);
      }
    },
    [pincodes, settingsDeliveryPincodes, onVerifiedChange],
  );

  useEffect(() => {
    const clean = normalizePincode(pinInput);
    if (/^\d{6}$/.test(clean)) {
      void verifyPin(clean);
    } else {
      setStatus({
        checked: false,
        available: false,
        message: '',
        servicePin: null,
      });
    }
  }, [pinInput, verifyPin]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void verifyPin(pinInput);
  };

  return (
    <div
      className={
        compact
          ? 'p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5'
          : 'rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-xs'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
          <Truck className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
          <span>Check Fast Local Delivery by PIN Code</span>
        </div>
        {status.available && status.servicePin && (
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            {status.servicePin.deliveryCharge === 0
              ? 'FREE Delivery'
              : `₹${status.servicePin.deliveryCharge} Delivery`}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={pinInput}
            onChange={(e) =>
              setPinInput(normalizePincode(e.target.value).replace(/\D/g, ''))
            }
            placeholder="Enter 6-digit PIN (e.g. 484774)"
            aria-label="Enter 6-digit delivery PIN code"
            className="w-full h-10 pl-8 pr-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
          />
        </div>
        <button
          type="submit"
          disabled={checking}
          className="h-10 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          {checking ? 'Checking...' : 'Check'}
        </button>
      </form>

      {activeQuickPins.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Service PINs:
          </span>
          {activeQuickPins.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setPinInput(code)}
              className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                normalizePincode(pinInput) === code
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-500'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      )}

      {status.checked && (
        <div
          className={`rounded-xl px-3 py-2.5 text-xs ${
            status.available
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          {status.available && status.servicePin ? (
            <div className="space-y-1">
              <div className="flex items-start gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Delivery Available at PIN{' '}
                  {normalizePincode(status.servicePin.pincode)}
                  {status.servicePin.villageName &&
                  status.servicePin.villageName !== 'Local Service Area'
                    ? ` (${status.servicePin.villageName})`
                    : ''}
                </span>
              </div>
              <div className="pl-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
                <span className="text-emerald-700 dark:text-emerald-300">
                  {status.servicePin.deliveryCharge === 0
                    ? 'FREE Delivery'
                    : `Delivery Charge: ₹${status.servicePin.deliveryCharge}`}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                  <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Est. Time:{' '}
                    {status.servicePin.estimatedDeliveryTime ||
                      DEFAULT_ESTIMATED_DELIVERY_TIME}
                  </span>
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{status.message}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
