import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  MapPin,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AppLanguage } from '../lib/i18n.ts';
import type { Customer } from '../types.ts';

interface CustomerOtpAuthFormProps {
  language?: AppLanguage;
  compact?: boolean;
  onLoginSuccess: (customer: Customer) => void;
}

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;

export const CustomerOtpAuthForm: React.FC<CustomerOtpAuthFormProps> = ({
  language = 'en',
  compact = false,
  onLoginSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Registration fields (all 5 mandatory + optional referral)
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [username, setUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = (params.get('ref') || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '');
      if (ref) {
        setReferralCode(ref);
        setMode('register');
      }
    } catch {
      // Ignore URL parse errors
    }
  }, []);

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

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedId = identifier.trim();
    const trimmedPass = loginPassword.trim();

    if (!trimmedId) {
      setError(
        language === 'hi'
          ? 'कृपया अपना यूज़रनेम या 10 अंकों का मोबाइल नंबर लिखें।'
          : 'Please enter your username or 10-digit mobile number.',
      );
      return;
    }
    if (!trimmedPass) {
      setError(
        language === 'hi'
          ? 'कृपया अपना पासवर्ड डालें।'
          : 'Please enter your password.',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: trimmedId,
          password: trimmedPass,
        }),
      });
      const data = await parseSafeJson(res);
      if (!res.ok) {
        const msg =
          typeof data.error === 'string' && data.error
            ? data.error
            : `Login failed (HTTP ${res.status}).`;
        setError(msg);
        return;
      }

      setIdentifier('');
      setLoginPassword('');
      onLoginSuccess(data.customer as Customer);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const cleanMobile = mobile.replace(/\D/g, '');
    const trimmedAddress = address.trim();
    const cleanUsername = username.trim().toLowerCase();
    const trimmedPassword = regPassword.trim();

    if (trimmedName.length < 2) {
      setError(
        language === 'hi'
          ? 'कृपया अपना पूरा नाम लिखें (कम से कम 2 अक्षर)।'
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

    if (trimmedAddress.length < 5) {
      setError(
        language === 'hi'
          ? 'कृपया डिलीवरी का पूरा पता लिखें।'
          : 'Please enter your complete delivery address (at least 5 characters).',
      );
      return;
    }

    if (!USERNAME_REGEX.test(cleanUsername)) {
      setError(
        language === 'hi'
          ? 'यूज़रनेम कम से कम 3 अक्षर का होना चाहिए (a-z, 0-9, ., _, -)।'
          : 'Username must be 3–24 characters using lowercase letters, numbers, dots, underscores, or hyphens.',
      );
      return;
    }

    if (trimmedPassword.length < 4) {
      setError(
        language === 'hi'
          ? 'पासवर्ड कम से कम 4 अक्षर/अंक का होना चाहिए।'
          : 'Password must be at least 4 characters long.',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          mobile: cleanMobile,
          address: trimmedAddress,
          username: cleanUsername,
          password: trimmedPassword,
          referralCode: referralCode.trim().toUpperCase(),
        }),
      });
      const data = await parseSafeJson(res);
      if (!res.ok) {
        const msg =
          typeof data.error === 'string' && data.error
            ? data.error
            : `Registration failed (HTTP ${res.status}).`;
        setError(msg);
        return;
      }

      setName('');
      setMobile('');
      setAddress('');
      setUsername('');
      setRegPassword('');
      setReferralCode('');
      onLoginSuccess(data.customer as Customer);
    } catch {
      setError('Network error during registration. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const inputHeight = compact ? 'h-10 text-xs sm:text-sm' : 'h-11 text-sm';

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Login | Sign Up */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError('');
          }}
          className={`min-h-[38px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
            mode === 'login'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>{language === 'hi' ? 'लॉगिन' : 'Login'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError('');
          }}
          className={`min-h-[38px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
            mode === 'register'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>{language === 'hi' ? 'नया अकाउंट (Sign Up)' : 'Sign Up'}</span>
        </button>
      </div>

      {mode === 'login' ? (
        <form onSubmit={handleLoginSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {language === 'hi'
                ? 'यूज़रनेम या 10-अंकों का मोबाइल नंबर'
                : 'Username or 10-Digit Mobile Number'}
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g., ramesh99 or 9876543210"
              className={`w-full ${inputHeight} px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {language === 'hi' ? 'पासवर्ड' : 'Password'}
            </label>
            <div className="relative">
              <input
                type={showLoginPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => {
                  setLoginPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter your password"
                className={`w-full ${inputHeight} pl-3.5 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600`}
              />
              <button
                type="button"
                onClick={() => setShowLoginPassword((prev) => !prev)}
                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showLoginPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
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
            <span>
              {loading
                ? 'Logging in...'
                : language === 'hi'
                ? 'लॉगिन करें'
                : 'Login to My Account'}
            </span>
          </button>

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            {language === 'hi' ? 'नए ग्राहक हैं? ' : 'New customer? '}
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className="font-bold text-blue-700 dark:text-blue-400 hover:underline"
            >
              {language === 'hi'
                ? 'यहाँ रजिस्टर करें'
                : 'Sign Up for your QR Card'}
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={handleRegisterSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {language === 'hi' ? 'पूरा नाम *' : 'Full Name *'}
            </label>
            <input
              type="text"
              required
              autoComplete="name"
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
                ? '10-अंकों का मोबाइल नंबर *'
                : '10-Digit Mobile Number *'}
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
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span>
                डिलीवरी का पूरा पता / Delivery Address *
              </span>
            </label>
            <textarea
              required
              rows={2}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                if (error) setError('');
              }}
              placeholder="जहाँ डिलीवरी चाहिए वहाँ का पूरा पता लिखें / Enter full address where delivery is required"
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {language === 'hi' ? 'यूज़रनेम (Username) *' : 'Username *'}
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setUsername(
                    e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''),
                  );
                  if (error) setError('');
                }}
                placeholder="e.g., ramesh99"
                className={`w-full ${inputHeight} px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-600`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {language === 'hi' ? 'सरल पासवर्ड *' : 'Password *'}
              </label>
              <div className="relative">
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => {
                    setRegPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Min 4 chars (e.g. 1234)"
                  className={`w-full ${inputHeight} pl-3.5 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600`}
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((prev) => !prev)}
                  aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showRegPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {language === 'hi'
              ? 'सरल पासवर्ड: कम से कम 4 अक्षर या नंबर (जैसे मोबाइल नंबर या कोई आसान पासवर्ड)।'
              : 'Simple password allowed: any 4+ characters or numbers (no special symbol rules).'}
          </p>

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
            <UserCheck className="w-4 h-4" />
            <span>
              {loading
                ? 'Creating Account...'
                : language === 'hi'
                ? 'अकाउंट बनाएं व QR कार्ड पाएं'
                : 'Create Account & Get QR Card'}
            </span>
          </button>

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            {language === 'hi' ? 'पहले से अकाउंट है? ' : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className="font-bold text-blue-700 dark:text-blue-400 hover:underline"
            >
              {language === 'hi' ? 'लॉगिन करें' : 'Login here'}
            </button>
          </p>
        </form>
      )}
    </div>
  );
};
