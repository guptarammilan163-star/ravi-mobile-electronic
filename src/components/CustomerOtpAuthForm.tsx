import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { AppLanguage } from '../lib/i18n.ts';
import type { Customer } from '../types.ts';

interface CustomerOtpAuthFormProps {
  language?: AppLanguage;
  compact?: boolean;
  onLoginSuccess: (customer: Customer) => void;
}

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export const CustomerOtpAuthForm: React.FC<CustomerOtpAuthFormProps> = ({
  language = 'en',
  compact = false,
  onLoginSuccess,
}) => {
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [otp, setOtp] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [whatsappOtpPreview, setWhatsappOtpPreview] = useState('');
  const [showWhatsappCode, setShowWhatsappCode] = useState(false);
  const [isExistingAccount, setIsExistingAccount] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const parseSafeJson = async (res: Response): Promise<Record<string, unknown>> => {
    const rawText = await res.text();
    if (!rawText) return {};
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return { error: rawText };
    } catch {
      return {
        error:
          rawText.trim().slice(0, 180) ||
          `Server returned HTTP ${res.status}.`,
      };
    }
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const sendOtpRequest = async () => {
    setError('');
    const trimmedName = name.trim();
    const cleanMobile = mobile.replace(/\D/g, '');

    if (trimmedName.length < 2) {
      setError(
        language === 'hi'
          ? 'कृपया अपना पूरा नाम लिखें।'
          : 'Please enter your full name (at least 2 characters).',
      );
      return;
    }

    if (!INDIAN_MOBILE_REGEX.test(cleanMobile)) {
      setError(
        language === 'hi'
          ? 'कृपया 6, 7, 8 या 9 से शुरू होने वाला सही 10 अंकों का मोबाइल नंबर डालें।'
          : 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/customers/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          mobile: cleanMobile,
        }),
      });
      const data = await parseSafeJson(res);
      if (!res.ok) {
        if (typeof data.retryAfterSeconds === 'number') {
          setCooldown(data.retryAfterSeconds);
        }
        const msg =
          typeof data.error === 'string' && data.error
            ? data.hint && typeof data.hint === 'string'
              ? `${data.error} (${data.hint})`
              : data.error
            : `Could not send OTP (HTTP ${res.status}).`;
        setError(msg);
        return;
      }

      setWhatsappOtpPreview(String(data.whatsappOtpCode || ''));
      setOtpToken(String(data.otpToken || ''));
      setIsExistingAccount(Boolean(data.isExisting));
      setShowWhatsappCode(false);
      setOtp('');
      setCooldown(Number(data.cooldownSeconds) || 60);
      setStep('otp');
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtpRequest();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanOtp = otp.replace(/\D/g, '');

    if (!/^\d{4}$/.test(cleanOtp)) {
      setError(
        language === 'hi'
          ? 'कृपया 4 अंकों का OTP डालें।'
          : 'Please enter the exact 4-digit OTP.',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/customers/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.replace(/\D/g, ''),
          referralCode: referralCode.trim().toUpperCase(),
          otp: cleanOtp,
          otpToken,
        }),
      });
      const data = await parseSafeJson(res);
      if (!res.ok) {
        const msg =
          typeof data.error === 'string' && data.error
            ? data.hint && typeof data.hint === 'string'
              ? `${data.error} (${data.hint})`
              : data.error
            : `OTP verification failed (HTTP ${res.status}).`;
        setError(msg);
        return;
      }
      setName('');
      setMobile('');
      setReferralCode('');
      setOtp('');
      setOtpToken('');
      setWhatsappOtpPreview('');
      setStep('details');
      onLoginSuccess(data.customer as Customer);
    } catch {
      setError('Network error during verification. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const cleanMobile = mobile.replace(/\D/g, '');
  const whatsappOtpMessage = `Ravi Mobile & Electronic Verification OTP for +91 ${cleanMobile} is: ${whatsappOtpPreview}`;
  const whatsappUrl = `https://wa.me/91${cleanMobile}?text=${encodeURIComponent(
    whatsappOtpMessage,
  )}`;

  const inputHeight = compact ? 'h-10 text-xs sm:text-sm' : 'h-11 text-sm';

  if (step === 'details') {
    return (
      <form onSubmit={handleStep1Submit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {language === 'hi' ? 'पूरा नाम' : 'Full Name'}
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            placeholder="e.g., Ramesh Kumar Gupta"
            className={`w-full ${inputHeight} px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600`}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {language === 'hi'
              ? '10-अंकों का मोबाइल नंबर'
              : '10-Digit Mobile Number'}
          </label>
          <div className="relative flex items-center">
            <span className="absolute left-3 text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
              +91
            </span>
            <input
              type="tel"
              inputMode="numeric"
              required
              maxLength={10}
              value={mobile}
              onChange={(e) => {
                setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                if (error) setError('');
              }}
              placeholder="9876543210"
              className={`w-full ${inputHeight} pl-11 pr-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-blue-600`}
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Must be 10 digits starting with 6, 7, 8, or 9
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {language === 'hi'
              ? 'रेफरल कोड (वैकल्पिक)'
              : 'Referral Code (Optional)'}
          </label>
          <input
            type="text"
            value={referralCode}
            onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
            placeholder="e.g., RAVI1234"
            className={`w-full ${inputHeight} px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:border-blue-600`}
          />
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <KeyRound className="w-4 h-4" />
          <span>{loading ? 'Sending OTP...' : 'Send OTP'}</span>
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleVerifyOtp} className="space-y-4">
      <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="truncate">
              {isExistingAccount
                ? 'Existing Card Found · Verify OTP'
                : 'Verify Mobile Number'}
            </span>
          </div>
          <div className="text-[11px] font-mono text-blue-700 dark:text-blue-300 mt-0.5">
            +91 {cleanMobile} ({name.trim()})
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setStep('details');
            setOtp('');
            setError('');
          }}
          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold text-blue-700 dark:text-blue-300 inline-flex items-center gap-1 shrink-0"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>Change</span>
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 text-center">
          {language === 'hi'
            ? '4-अंकों का सत्यापन OTP डालें'
            : 'Enter 4-Digit Verification OTP'}
        </label>
        <input
          type="tel"
          inputMode="numeric"
          autoFocus
          required
          maxLength={4}
          value={otp}
          onChange={(e) => {
            setOtp(e.target.value.replace(/\D/g, '').slice(0, 4));
            if (error) setError('');
          }}
          placeholder="• • • •"
          className="w-full h-12 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-center text-xl font-mono font-extrabold tracking-[0.55em] text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
        />
      </div>

      {/* WhatsApp OTP Helper + 60s Countdown Resend */}
      <div className="space-y-2.5">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setShowWhatsappCode(true)}
          className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Get OTP on WhatsApp</span>
        </a>

        {showWhatsappCode && whatsappOtpPreview && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center">
            <div className="text-[11px] text-emerald-800 dark:text-emerald-200 font-medium">
              Instant WhatsApp Verification OTP for +91 {cleanMobile}:
            </div>
            <div className="text-lg font-mono font-extrabold tracking-[0.3em] text-emerald-700 dark:text-emerald-300 mt-0.5">
              {whatsappOtpPreview}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between text-xs pt-0.5">
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            {cooldown > 0
              ? `Resend OTP in ${cooldown}s`
              : "Didn't get the OTP?"}
          </span>
          <button
            type="button"
            disabled={cooldown > 0 || loading}
            onClick={() => void sendOtpRequest()}
            className={`inline-flex items-center gap-1 font-semibold ${
              cooldown > 0
                ? 'text-slate-400 cursor-not-allowed'
                : 'text-blue-700 dark:text-blue-400 hover:underline'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Resend OTP</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || otp.length !== 4}
        className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>
          {loading
            ? 'Verifying...'
            : isExistingAccount
            ? 'Verify OTP & Open My Card'
            : 'Verify OTP & Create QR Card'}
        </span>
      </button>
    </form>
  );
};
