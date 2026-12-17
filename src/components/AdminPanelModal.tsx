import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Award,
  BadgePercent,
  Ban,
  BarChart3,
  BellRing,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  Gift,
  ImagePlus,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Package,
  Pencil,
  PhoneCall,
  Pin,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  UserPlus,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_ESTIMATED_DELIVERY_TIME,
  DEFAULT_FEATURED_PRODUCTS_LIMIT,
  DEFAULT_LOYALTY_TIERS,
  DEFAULT_STORE_CARD_DISCOUNT_PERCENT,
  ORDER_STATUS_STEPS,
  getCategoryAttributeFields,
  getProductColors,
  getProductImages,
  normalizeFeaturedProductsLimit,
  normalizePincode,
  normalizeStoreCardDiscountPercent,
  type CategoryTaxonomy,
  type Customer,
  type LoyaltyTierConfig,
  type MainCategory,
  type Order,
  type OrderStatus,
  type Product,
  type ServicePincode,
  type StoreSettings,
} from '../types.ts';
import { compressImageFiles } from '../lib/image-compress.ts';
import { syncPwaAppIcons } from '../lib/pwa-icon-sync.ts';
import { AdminRepairControlCard } from './AdminRepairControlCard.tsx';
import { InvoiceModal } from './InvoiceModal.tsx';
import { ProductVisual } from './ProductVisual.tsx';
import { StoreLogo } from './StoreLogo.tsx';

interface AdminPanelModalProps {
  open: boolean;
  adminToken: string | null;
  products: Product[];
  pincodes: ServicePincode[];
  orders: Order[];
  categoryTaxonomy: CategoryTaxonomy[];
  settings: StoreSettings;
  latestAlertOrder: Order | null;
  onDismissAlert: () => void;
  onAuthSuccess: (token: string) => void;
  onLockout: (untilTimestamp?: number) => void;
  onLogout: () => void;
  onClose: () => void;
  onRefreshData: () => Promise<void>;
  onSettingsUpdated: (settings: StoreSettings) => void;
  onTaxonomyUpdated: (taxonomy: CategoryTaxonomy[]) => void;
}

type AdminTab =
  | 'overview'
  | 'card'
  | 'order-delivery'
  | 'category-campaign'
  | 'ai-product';
type AnalyticsRange = '7D' | '30D' | '6M' | '1Y';

interface AnalyticsData {
  range: AnalyticsRange;
  totalRevenue: number;
  ordersCount: number;
  qrDiscountsGiven: number;
  totalProducts: number;
  activePincodes: number;
  loyaltyUsersCount: number;
  activeQrCardsCount?: number;
  series: { label: string; revenue: number; count: number }[];
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  adminToken,
  products,
  pincodes,
  orders,
  categoryTaxonomy,
  settings,
  latestAlertOrder,
  onDismissAlert,
  onAuthSuccess,
  onLockout,
  onLogout,
  onClose,
  onRefreshData,
  onSettingsUpdated,
  onTaxonomyUpdated,
}) => {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeToken, setPasscodeToken] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [failedAuthAttempts, setFailedAuthAttempts] = useState(0);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  // --- TAB 1: Overview ---
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('30D');
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [logoPreview, setLogoPreview] = useState(settings.logoUrl);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [newAdminPin, setNewAdminPin] = useState('');
  const [backupLoading, setBackupLoading] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');
  const [backupError, setBackupError] = useState('');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [pastedBackupJson, setPastedBackupJson] = useState('');
  const [featuredLimitInput, setFeaturedLimitInput] = useState(
    String(
      settings.featuredProductsLimit ?? DEFAULT_FEATURED_PRODUCTS_LIMIT,
    ),
  );
  const [savingFeaturedLimit, setSavingFeaturedLimit] = useState(false);
  const [featuredLimitMsg, setFeaturedLimitMsg] = useState('');
  const [storeCardDiscountInput, setStoreCardDiscountInput] = useState(
    String(
      settings.storeCardDiscountPercent ?? DEFAULT_STORE_CARD_DISCOUNT_PERCENT,
    ),
  );
  const [savingCardDiscount, setSavingCardDiscount] = useState(false);
  const [cardDiscountMsg, setCardDiscountMsg] = useState('');

  // --- TAB 2: Card & Wallet Controller ---
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [cardSearch, setCardSearch] = useState('');
  const [selectedCard, setSelectedCard] = useState<Customer | null>(null);
  const [cardMsg, setCardMsg] = useState('');
  const [walletInput, setWalletInput] = useState('100');
  const [pointsInput, setPointsInput] = useState('50');
  const [manualTierPct, setManualTierPct] = useState('10');
  const [offlineAmount, setOfflineAmount] = useState('');
  const [offlinePct, setOfflinePct] = useState('10');
  const [offlineItemTitle, setOfflineItemTitle] = useState('');
  const [offlineResult, setOfflineResult] = useState('');
  const [lastOfflineOrder, setLastOfflineOrder] = useState<Order | null>(null);
  const [cardCameraActive, setCardCameraActive] = useState(false);
  const cardVideoRef = useRef<HTMLVideoElement | null>(null);
  const cardCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [showNewCardForm, setShowNewCardForm] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustWallet, setNewCustWallet] = useState('0');
  const [newCustTier, setNewCustTier] = useState('5');
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    heading?: string;
    confirmLabel?: string;
    busyLabel?: string;
    tone?: 'danger' | 'warning';
    title: string;
    detail: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // --- TAB 3: Order & Delivery & Bill Invoice ---
  const [orderRiskFilter, setOrderRiskFilter] = useState<'all' | 'high-risk'>(
    'all',
  );
  const [scanningOrderId, setScanningOrderId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [orderActionMsg, setOrderActionMsg] = useState('');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [invoiceEditMode, setInvoiceEditMode] = useState(false);
  const [invoiceAutoPrint, setInvoiceAutoPrint] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [newVillage, setNewVillage] = useState('');
  const [newDistrict, setNewDistrict] = useState<'Shahdol' | 'Umaria'>(
    'Shahdol',
  );
  const [newDeliveryCharge, setNewDeliveryCharge] = useState('0');
  const [newEstimatedTime, setNewEstimatedTime] = useState(
    DEFAULT_ESTIMATED_DELIVERY_TIME,
  );
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editPinCode, setEditPinCode] = useState('');
  const [editVillage, setEditVillage] = useState('');
  const [editDistrict, setEditDistrict] = useState<'Shahdol' | 'Umaria'>(
    'Shahdol',
  );
  const [editDeliveryCharge, setEditDeliveryCharge] = useState('0');
  const [editEstimatedTime, setEditEstimatedTime] = useState(
    DEFAULT_ESTIMATED_DELIVERY_TIME,
  );
  const [savingPinEdit, setSavingPinEdit] = useState(false);
  const [pinMsg, setPinMsg] = useState('');

  // --- TAB 4: Category & Campaign ---
  const [tickerText, setTickerText] = useState(settings.offerTickerText);
  const [tickerEnabled, setTickerEnabled] = useState(settings.offerTickerEnabled);
  const [offerStart, setOfferStart] = useState(settings.offerScheduleStart || '');
  const [offerEnd, setOfferEnd] = useState(settings.offerScheduleEnd || '');
  const [heroBannerPreview, setHeroBannerPreview] = useState(
    settings.heroBannerUrl || '',
  );
  const [referralType, setReferralType] = useState<'points' | 'wallet'>(
    settings.referralRewardType === 'wallet' ? 'wallet' : 'points',
  );
  const [referralReferrer, setReferralReferrer] = useState(
    String(settings.referralRewardReferrer ?? 100),
  );
  const [referralFriend, setReferralFriend] = useState(
    String(settings.referralRewardFriend ?? 50),
  );
  const [loyaltyTiers, setLoyaltyTiers] = useState<LoyaltyTierConfig[]>(
    settings.loyaltyTiers && settings.loyaltyTiers.length > 0
      ? settings.loyaltyTiers
      : DEFAULT_LOYALTY_TIERS,
  );
  const [campaignMsg, setCampaignMsg] = useState('');
  const [newSubCategoryDept, setNewSubCategoryDept] =
    useState<MainCategory>('Fashion');
  const [newSubCategoryName, setNewSubCategoryName] = useState('');
  const [categoryMsg, setCategoryMsg] = useState('');

  // --- TAB 5: Add / Edit Product with AI ---
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productImages, setProductImages] = useState<string[]>([]);
  const [compressingPhotos, setCompressingPhotos] = useState(false);
  const [productColors, setProductColors] = useState<string[]>([]);
  const [colorDraftInput, setColorDraftInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MainCategory>('Mobiles');
  const [subcategory, setSubcategory] = useState('Android');
  const [description, setDescription] = useState('');
  const [specsText, setSpecsText] = useState('');
  const [attributes, setAttributes] = useState<Record<string, string>>({});
  const [mrp, setMrp] = useState('');
  const [price, setPrice] = useState('');
  const [qrDiscountPercent, setQrDiscountPercent] = useState('10');
  const [inStock, setInStock] = useState(true);
  const [isFeatured, setIsFeatured] = useState(true);
  const [featuredPriority, setFeaturedPriority] = useState('1');
  const [savingProduct, setSavingProduct] = useState(false);
  const [productMsg, setProductMsg] = useState('');

  useEffect(() => {
    setTickerText(settings.offerTickerText);
    setTickerEnabled(settings.offerTickerEnabled);
    setOfferStart(settings.offerScheduleStart || '');
    setOfferEnd(settings.offerScheduleEnd || '');
    setLogoPreview(settings.logoUrl);
    setHeroBannerPreview(settings.heroBannerUrl || '');
    setReferralType(
      settings.referralRewardType === 'wallet' ? 'wallet' : 'points',
    );
    setReferralReferrer(String(settings.referralRewardReferrer ?? 100));
    setReferralFriend(String(settings.referralRewardFriend ?? 50));
    if (settings.loyaltyTiers && settings.loyaltyTiers.length > 0) {
      setLoyaltyTiers(settings.loyaltyTiers);
    }
    setFeaturedLimitInput(
      String(
        normalizeFeaturedProductsLimit(settings.featuredProductsLimit),
      ),
    );
    setStoreCardDiscountInput(
      String(
        normalizeStoreCardDiscountPercent(settings.storeCardDiscountPercent),
      ),
    );
  }, [settings]);

  useEffect(() => {
    const subs =
      categoryTaxonomy.find((c) => c.category === category)?.subcategories ?? [];
    if (subs.length > 0 && !subs.includes(subcategory)) {
      setSubcategory(subs[0]);
    }
  }, [category, categoryTaxonomy, subcategory]);

  const fetchAnalytics = async (range: AnalyticsRange, token: string) => {
    setAnalyticsLoading(true);
    try {
      const res = await fetch(`/api/admin/analytics?range=${range}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as AnalyticsData;
        setAnalytics(data);
      }
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const fetchCustomers = async (query: string, token: string) => {
    const res = await fetch(
      `/api/admin/customers?q=${encodeURIComponent(query)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (res.ok) {
      const data = await res.json();
      const list = (data.customers || []) as Customer[];
      setCustomers(list);
      if (selectedCard) {
        const refreshed = list.find((c) => c.id === selectedCard.id);
        if (refreshed) {
          setSelectedCard(refreshed);
          setManualTierPct(String(refreshed.tierPercent || 5));
          setOfflinePct(String(refreshed.tierPercent || 5));
        }
      } else if (list.length > 0 && !query) {
        setSelectedCard(list[0]);
        setManualTierPct(String(list[0].tierPercent || 5));
        setOfflinePct(String(list[0].tierPercent || 5));
      }
    }
  };

  useEffect(() => {
    if (open && adminToken && activeTab === 'overview') {
      void fetchAnalytics(analyticsRange, adminToken);
    }
  }, [open, adminToken, activeTab, analyticsRange]);

  useEffect(() => {
    if (open && adminToken && activeTab === 'card') {
      void fetchCustomers(cardSearch, adminToken);
    }
  }, [open, adminToken, activeTab]);

  // Camera QR scanner inside Card tab
  useEffect(() => {
    if (!cardCameraActive || !open || activeTab !== 'card') return;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const startCam = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (cardVideoRef.current) {
          cardVideoRef.current.srcObject = stream;
          await cardVideoRef.current.play();
        }
        const loop = () => {
          if (cancelled) return;
          const v = cardVideoRef.current;
          const c = cardCanvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code?.data) {
                const scanned = code.data.trim().toUpperCase();
                setCardSearch(scanned);
                setCardCameraActive(false);
                if (adminToken) {
                  void fetchCustomers(scanned, adminToken);
                }
                return;
              }
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch {
        setCardCameraActive(false);
        setCardMsg('Camera unavailable. Search by QR ID or mobile instead.');
      }
    };
    void startCam();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [cardCameraActive, open, activeTab, adminToken]);

  useEffect(() => {
    if (!open) {
      setPasscode('');
      setShowPasscode(false);
      setPasscodeToken(null);
      setPin('');
      setAuthError('');
      setFailedAuthAttempts(0);
    }
  }, [open]);

  if (!open) return null;

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${adminToken || ''}`,
  });

  const parseSafeAuthJson = async (res: Response): Promise<Record<string, unknown>> => {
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

  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/verify-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await parseSafeAuthJson(res);
      if (res.status === 429) {
        setPasscode('');
        setPasscodeToken(null);
        setPin('');
        setFailedAuthAttempts(0);
        onLockout(typeof data.lockedUntil === 'number' ? data.lockedUntil : undefined);
        return;
      }
      if (res.status >= 500) {
        const msg =
          typeof data.error === 'string' && data.error
            ? data.hint && typeof data.hint === 'string'
              ? `${data.error} (${data.hint})`
              : data.error
            : `Backend error (HTTP ${res.status}).`;
        setAuthError(msg);
        return;
      }
      if (!res.ok) {
        const nextFails = failedAuthAttempts + 1;
        setFailedAuthAttempts(nextFails);
        if (nextFails >= 3) {
          setPasscode('');
          setPasscodeToken(null);
          setPin('');
          setFailedAuthAttempts(0);
          onLockout(typeof data.lockedUntil === 'number' ? data.lockedUntil : undefined);
          return;
        }
        setAuthError(
          typeof data.error === 'string' && data.error
            ? data.error
            : 'Incorrect Security Passcode.',
        );
        return;
      }
      setPasscode('');
      setShowPasscode(false);
      setAuthError('');
      setPasscodeToken(String(data.passcodeToken || ''));
    } catch {
      setAuthError('Network error.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, passcodeToken }),
      });
      const data = await parseSafeAuthJson(res);
      if (res.status === 429) {
        setPasscode('');
        setPasscodeToken(null);
        setPin('');
        setFailedAuthAttempts(0);
        onLockout(typeof data.lockedUntil === 'number' ? data.lockedUntil : undefined);
        return;
      }
      if (res.status === 403) {
        setPasscodeToken(null);
        setPin('');
        setAuthError(
          typeof data.error === 'string' && data.error
            ? data.error
            : 'Step 1 security verification required.',
        );
        return;
      }
      if (res.status >= 500) {
        const msg =
          typeof data.error === 'string' && data.error
            ? data.hint && typeof data.hint === 'string'
              ? `${data.error} (${data.hint})`
              : data.error
            : `Backend error (HTTP ${res.status}).`;
        setAuthError(msg);
        return;
      }
      if (!res.ok) {
        const nextFails = failedAuthAttempts + 1;
        setFailedAuthAttempts(nextFails);
        if (nextFails >= 3) {
          setPasscode('');
          setPasscodeToken(null);
          setPin('');
          setFailedAuthAttempts(0);
          onLockout(typeof data.lockedUntil === 'number' ? data.lockedUntil : undefined);
          return;
        }
        setAuthError(
          typeof data.error === 'string' && data.error
            ? data.error
            : 'Incorrect PIN.',
        );
        return;
      }
      setPin('');
      setPasscodeToken(null);
      setFailedAuthAttempts(0);
      setAuthError('');
      onAuthSuccess(String(data.token || ''));
    } catch {
      setAuthError('Network error.');
    } finally {
      setAuthLoading(false);
    }
  };

  // --- Card & Wallet Actions ---
  const handleUpdateCustomerCard = async (
    customerId: string,
    payload: Record<string, unknown>,
    successLabel: string,
  ) => {
    setCardMsg('');
    const res = await fetch(`/api/admin/customers/${customerId}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setCardMsg(data.error || 'Failed to update customer card.');
      return;
    }
    const updated = data.customer as Customer;
    setSelectedCard(updated);
    setManualTierPct(String(updated.tierPercent));
    setOfflinePct(String(updated.tierPercent));
    setCustomers((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c)),
    );
    setCardMsg(successLabel);
  };

  const handleCreateCustomerCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setCardMsg('');
    const res = await fetch('/api/admin/customers', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        name: newCustName,
        mobile: newCustMobile,
        walletBalance: Number(newCustWallet) || 0,
        tierPercent: Number(newCustTier) || 5,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCardMsg(data.error || 'Could not create QR card.');
      return;
    }
    const created = data.customer as Customer;
    setCustomers((prev) => [created, ...prev]);
    setSelectedCard(created);
    setNewCustName('');
    setNewCustMobile('');
    setNewCustWallet('0');
    setShowNewCardForm(false);
    setCardMsg(`Created QR Card ${created.qrId} for ${created.name}!`);
  };

  const handleApplyOfflineSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard) return;
    setOfflineResult('');
    const res = await fetch('/api/admin/offline-sale', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        qrId: selectedCard.qrId,
        amount: Number(offlineAmount),
        discountPercent: Number(offlinePct),
        itemTitle: offlineItemTitle.trim() || 'In-Store Counter Purchase',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setOfflineResult(data.error || 'Counter billing failed.');
      return;
    }
    const updated = data.customer as Customer;
    setSelectedCard(updated);
    setCustomers((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c)),
    );
    if (data.order) {
      setLastOfflineOrder(data.order as Order);
    }
    setOfflineResult(
      `Bill Saved! Discount: ₹${data.billSummary.discountAmount} (${data.billSummary.discountPercent}%) · Final: ₹${data.billSummary.finalPayable} · Tier now ${updated.tierPercent}%`,
    );
    setOfflineAmount('');
    setOfflineItemTitle('');
    await onRefreshData();
    if (adminToken) {
      void fetchAnalytics(analyticsRange, adminToken);
    }
  };

  const handleResetCustomerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard) return;
    const trimmed = resetPasswordInput.trim();
    if (trimmed.length < 4) {
      setCardMsg('New password must be at least 4 characters long.');
      return;
    }
    setResettingPassword(true);
    setCardMsg('');
    try {
      const res = await fetch(
        `/api/admin/customers/${selectedCard.id}/reset-password`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ newPassword: trimmed }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setCardMsg(data.error || 'Could not reset password.');
        return;
      }
      setResetPasswordInput('');
      setShowResetPassword(false);
      setCardMsg(
        data.message || `Password reset successfully for ${selectedCard.name}.`,
      );
    } catch {
      setCardMsg('Network error resetting customer password.');
    } finally {
      setResettingPassword(false);
    }
  };

  const handleRequestDeleteCustomer = (cust: Customer) => {
    setConfirmDialog({
      title: `Delete Customer "${cust.name}"`,
      detail: `Remove ${cust.name} (+91 ${cust.mobile}, ${cust.qrId}) permanently from Supabase?`,
      onConfirm: async () => {
        setCardMsg('');
        const res = await fetch(`/api/admin/customers/${cust.id}`, {
          method: 'DELETE',
          headers: authHeaders(),
        });
        const data = await res.json();
        if (!res.ok) {
          setCardMsg(data.error || 'Could not delete customer.');
          return;
        }
        const remaining = customers.filter((c) => c.id !== cust.id);
        setCustomers(remaining);
        setSelectedCard(remaining[0] || null);
        setCardMsg(`Deleted customer ${cust.name} (${cust.qrId}).`);
      },
    });
  };

  // --- AI Product Actions ---
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remainingSlots = Math.max(0, 5 - productImages.length);
    if (remainingSlots === 0) {
      setProductMsg('Maximum 5 photos allowed per product. Remove one to add another.');
      e.target.value = '';
      return;
    }

    setCompressingPhotos(true);
    setProductMsg('');
    try {
      const compressed = await compressImageFiles(files, remainingSlots, {
        maxDimension: 800,
        quality: 0.72,
        maxBytes: 120_000,
      });
      if (compressed.length > 0) {
        setProductImages((prev) => [...prev, ...compressed].slice(0, 5));
        if (files.length > remainingSlots) {
          setProductMsg(`Added ${compressed.length} optimized photo(s) (max 5 total).`);
        }
      }
    } catch (err) {
      setProductMsg(
        err instanceof Error
          ? err.message
          : 'Could not process one or more photos. Please choose JPEG, PNG, or WebP.',
      );
    } finally {
      setCompressingPhotos(false);
      e.target.value = '';
    }
  };

  const handleToggleProductColor = (colorName: string) => {
    const clean = colorName.trim();
    if (!clean) return;
    setProductColors((prev) => {
      const exists = prev.some((c) => c.toLowerCase() === clean.toLowerCase());
      return exists
        ? prev.filter((c) => c.toLowerCase() !== clean.toLowerCase())
        : [...prev, clean];
    });
  };

  const handleAddColorFromInput = () => {
    const parts = colorDraftInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setProductColors((prev) => {
      const next = [...prev];
      for (const part of parts) {
        if (!next.some((c) => c.toLowerCase() === part.toLowerCase())) {
          next.push(part);
        }
      }
      return next;
    });
    setColorDraftInput('');
  };

  const handleAiAnalyze = async () => {
    const primaryPhoto = productImages[0];
    if (!primaryPhoto) return;
    setAnalyzing(true);
    setProductMsg('');
    try {
      const res = await fetch('/api/admin/analyze-product', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ imageDataUrl: primaryPhoto }),
      });
      const data = await res.json();
      if (data.unavailable || !res.ok || !data.suggestion) {
        setProductMsg(
          data.message ||
            data.error ||
            'AI auto-fill is busy right now, you can still fill details manually and save',
        );
        return;
      }
      const s = data.suggestion;
      setTitle(s.title || '');
      setCategory(s.category || 'Accessories');
      setSubcategory(s.subcategory || '');
      setDescription(s.description || '');
      setSpecsText(Array.isArray(s.specs) ? s.specs.join('\n') : '');
      setAttributes(s.attributes || {});
      if (s.attributes?.color && typeof s.attributes.color === 'string') {
        const parsedColors = s.attributes.color
          .split(/[,/|]+/)
          .map((c: string) => c.trim())
          .filter(Boolean);
        if (parsedColors.length > 0) {
          setProductColors(parsedColors);
        }
      }
      setMrp(String(s.mrp || ''));
      setPrice(String(s.price || ''));
      setQrDiscountPercent(String(s.qrDiscountPercent || 10));
      setProductMsg(
        'AI auto-filled title, category, smart specs & pricing! Review and click Save.',
      );
    } catch {
      setProductMsg(
        'AI auto-fill is busy right now, you can still fill details manually and save',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setTitle('');
    setDescription('');
    setSpecsText('');
    setAttributes({});
    setProductColors([]);
    setColorDraftInput('');
    setMrp('');
    setPrice('');
    setQrDiscountPercent('10');
    setInStock(true);
    setIsFeatured(true);
    setFeaturedPriority('1');
    setProductImages([]);
  };

  const handleStartEditProduct = (prod: Product) => {
    setEditingProductId(prod.id);
    setTitle(prod.title);
    setCategory(prod.category);
    setSubcategory(prod.subcategory);
    setDescription(prod.description || '');
    setSpecsText(Array.isArray(prod.specs) ? prod.specs.join('\n') : '');
    setAttributes(prod.attributes || {});
    setProductColors(getProductColors(prod));
    setColorDraftInput('');
    setMrp(String(prod.mrp));
    setPrice(String(prod.price));
    setQrDiscountPercent(String(prod.qrDiscountPercent || 10));
    setInStock(prod.inStock !== false);
    setIsFeatured(Boolean(prod.isFeatured));
    setFeaturedPriority(String(prod.featuredPriority ?? 10));
    const existingImages = getProductImages(prod).filter(
      (u) => u && u !== 'svg:generic',
    );
    setProductImages(existingImages);
    setProductMsg(`Editing "${prod.title}" — changes save directly to Supabase.`);
    setActiveTab('ai-product');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setProductMsg('');
    try {
      const pendingColors = colorDraftInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const mergedColors = [...productColors];
      for (const c of pendingColors) {
        if (!mergedColors.some((x) => x.toLowerCase() === c.toLowerCase())) {
          mergedColors.push(c);
        }
      }

      const finalImages = productImages.slice(0, 5);
      const payload = {
        title,
        category,
        subcategory,
        description,
        specs: specsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        attributes,
        colors: mergedColors,
        mrp: Number(mrp),
        price: Number(price),
        qrDiscountPercent: Number(qrDiscountPercent),
        inStock,
        isFeatured,
        featuredPriority: Number(featuredPriority) || 10,
        images: finalImages.length > 0 ? finalImages : ['svg:generic'],
        imageUrl: finalImages[0] || 'svg:generic',
      };
      const isEdit = Boolean(editingProductId);
      const res = await fetch(
        isEdit ? `/api/admin/products/${editingProductId}` : '/api/admin/products',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: authHeaders(),
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setProductMsg(data.error || 'Could not save product.');
        return;
      }
      resetProductForm();
      setProductMsg(
        isEdit
          ? 'Product updated live in Supabase!'
          : 'Product added live to Store Catalog!',
      );
      await onRefreshData();
    } catch {
      setProductMsg('Network error saving product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleFeatured = async (prod: Product) => {
    await fetch(`/api/admin/products/${prod.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ isFeatured: !prod.isFeatured }),
    });
    await onRefreshData();
  };

  const handleUpdatePriority = async (prod: Product, nextPriority: number) => {
    await fetch(`/api/admin/products/${prod.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ featuredPriority: nextPriority }),
    });
    await onRefreshData();
  };

  const handleRequestDeleteProduct = (prod: Product) => {
    setConfirmDialog({
      title: `Delete Product "${prod.title}"`,
      detail: 'Remove this product permanently from the Store Catalog & Supabase?',
      onConfirm: async () => {
        const res = await fetch(`/api/admin/products/${prod.id}`, {
          method: 'DELETE',
          headers: authHeaders(),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setProductMsg(data.error || 'Could not delete product.');
          return;
        }
        if (editingProductId === prod.id) {
          resetProductForm();
        }
        setProductMsg(`Deleted "${prod.title}" from store catalog.`);
        await onRefreshData();
      },
    });
  };

  // --- Category & Campaign Actions ---
  const handleAddSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryMsg('');
    const res = await fetch('/api/admin/categories/subcategory', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        category: newSubCategoryDept,
        subcategory: newSubCategoryName,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCategoryMsg(data.error || 'Could not add sub-category.');
      return;
    }
    setNewSubCategoryName('');
    setCategoryMsg('Sub-category added!');
    onTaxonomyUpdated(data.categoryTaxonomy);
  };

  const handleRemoveSubcategory = async (
    dept: MainCategory,
    subName: string,
  ) => {
    setCategoryMsg('');
    const res = await fetch('/api/admin/categories/subcategory', {
      method: 'DELETE',
      headers: authHeaders(),
      body: JSON.stringify({ category: dept, subcategory: subName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCategoryMsg(data.error || 'Could not remove sub-category.');
      return;
    }
    onTaxonomyUpdated(data.categoryTaxonomy);
  };

  const handleHeroBannerFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setHeroBannerPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCampaignSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setCampaignMsg('');
    try {
      const payload: Record<string, unknown> = {
        offerTickerText: tickerText,
        offerTickerEnabled: tickerEnabled,
        offerScheduleStart: offerStart,
        offerScheduleEnd: offerEnd,
        referralRewardType: referralType,
        referralRewardReferrer: Number(referralReferrer) || 0,
        referralRewardFriend: Number(referralFriend) || 0,
        loyaltyTiers,
      };
      if (heroBannerPreview !== (settings.heroBannerUrl || '')) {
        payload.heroBannerDataUrl = heroBannerPreview;
      }
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setCampaignMsg(data.error || 'Could not save campaigns.');
        return;
      }
      onSettingsUpdated(data.settings);
      setCampaignMsg(
        'Top Ticker, Hero Banner, Refer & Earn & QR Tiers saved live!',
      );
    } catch {
      setCampaignMsg('Network error saving campaigns.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRequestDeleteOfferBanner = () => {
    setConfirmDialog({
      title: 'Delete Offer Banner',
      detail: 'Clear and disable the top scrolling Offer Ticker banner live?',
      onConfirm: async () => {
        setCampaignMsg('');
        const res = await fetch('/api/admin/settings', {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify({
            offerTickerText: '',
            offerTickerEnabled: false,
            offerScheduleStart: '',
            offerScheduleEnd: '',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setCampaignMsg(data.error || 'Could not delete offer banner.');
          return;
        }
        setTickerText('');
        setTickerEnabled(false);
        setOfferStart('');
        setOfferEnd('');
        onSettingsUpdated(data.settings);
        setCampaignMsg('Offer Banner deleted & disabled live!');
      },
    });
  };

  const handleRequestDeleteHeroBanner = () => {
    setConfirmDialog({
      title: 'Delete Custom Hero Banner',
      detail: 'Delete the uploaded custom Hero Banner image from the Home page?',
      onConfirm: async () => {
        setCampaignMsg('');
        const res = await fetch('/api/admin/settings', {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify({
            heroBannerDataUrl: '',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setCampaignMsg(data.error || 'Could not delete hero banner.');
          return;
        }
        setHeroBannerPreview('');
        onSettingsUpdated(data.settings);
        setCampaignMsg('Custom Hero Banner deleted!');
      },
    });
  };

  // --- Orders & Pincodes ---
  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
  ) => {
    setOrderActionMsg('');
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setOrderActionMsg(data.error || 'Could not update order status.');
      return;
    }
    await onRefreshData();
  };

  const handleCancelOrder = async (ord: Order) => {
    setOrderActionMsg('');
    setCancellingOrderId(ord.id);
    try {
      const res = await fetch(`/api/admin/orders/${ord.id}/status`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status: 'Cancelled' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrderActionMsg(data.error || 'Could not cancel order.');
        return;
      }
      await onRefreshData();
      setOrderActionMsg(`Order ${ord.orderNumber} cancelled.`);
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleRequestDeleteOrder = (ord: Order) => {
    setOrderActionMsg('');
    setConfirmDialog({
      heading: 'Are you sure you want to permanently delete this order?',
      confirmLabel: 'Yes, Delete Order',
      title: `${ord.orderNumber} · ${ord.customerName} (₹${ord.totalAmount.toLocaleString('en-IN')})`,
      detail:
        'This order record will be permanently removed from Supabase and both Admin & Customer history.',
      onConfirm: async () => {
        const res = await fetch(`/api/admin/orders/${ord.id}`, {
          method: 'DELETE',
          headers: authHeaders(),
        });
        const data = await res.json();
        if (!res.ok) {
          setOrderActionMsg(data.error || 'Could not delete order.');
          return;
        }
        await onRefreshData();
        setOrderActionMsg(`Order ${ord.orderNumber} permanently deleted.`);
      },
    });
  };

  const handleAiFraudScan = async (orderId: string) => {
    setScanningOrderId(orderId);
    try {
      await fetch(`/api/admin/orders/${orderId}/fraud-check`, {
        method: 'POST',
        headers: authHeaders(),
      });
      await onRefreshData();
    } finally {
      setScanningOrderId(null);
    }
  };

  const handleAddPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg('');
    const normalizedPin = normalizePincode(newPin);
    const res = await fetch('/api/admin/pincodes', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        pincode: normalizedPin,
        villageName: newVillage.trim() || 'Local Service Area',
        district: newDistrict,
        deliveryCharge: Math.max(0, Math.round(Number(newDeliveryCharge) || 0)),
        estimatedDeliveryTime:
          newEstimatedTime.trim() || DEFAULT_ESTIMATED_DELIVERY_TIME,
        isActive: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPinMsg(data.error || 'Could not add pincode.');
      return;
    }
    setNewPin('');
    setNewVillage('');
    setNewDeliveryCharge('0');
    setNewEstimatedTime(DEFAULT_ESTIMATED_DELIVERY_TIME);
    setPinMsg(`Pincode ${data.pincode.pincode} saved.`);
    await onRefreshData();
  };

  const startEditPincode = (pinObj: ServicePincode) => {
    setEditingPinId(pinObj.id);
    setEditPinCode(normalizePincode(pinObj.pincode));
    setEditVillage(
      pinObj.villageName === 'Local Service Area' ? '' : pinObj.villageName,
    );
    setEditDistrict(pinObj.district === 'Umaria' ? 'Umaria' : 'Shahdol');
    setEditDeliveryCharge(String(pinObj.deliveryCharge ?? 0));
    setEditEstimatedTime(
      pinObj.estimatedDeliveryTime || DEFAULT_ESTIMATED_DELIVERY_TIME,
    );
    setPinMsg('');
  };

  const handleSaveEditPincode = async (pinObj: ServicePincode) => {
    setPinMsg('');
    const cleanPin = normalizePincode(editPinCode);
    if (!/^\d{6}$/.test(cleanPin)) {
      setPinMsg('Please enter a valid 6-digit PIN code.');
      return;
    }
    setSavingPinEdit(true);
    try {
      const res = await fetch(`/api/admin/pincodes/${pinObj.id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          pincode: cleanPin,
          villageName: editVillage.trim() || 'Local Service Area',
          district: editDistrict,
          deliveryCharge: Math.max(
            0,
            Math.round(Number(editDeliveryCharge) || 0),
          ),
          estimatedDeliveryTime:
            editEstimatedTime.trim() || DEFAULT_ESTIMATED_DELIVERY_TIME,
          isActive: pinObj.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinMsg(data.error || 'Could not update pincode.');
        return;
      }
      setEditingPinId(null);
      setPinMsg(`Updated PIN ${data.pincode.pincode} settings.`);
      await onRefreshData();
    } finally {
      setSavingPinEdit(false);
    }
  };

  const handleTogglePincode = async (pinObj: ServicePincode) => {
    await fetch(`/api/admin/pincodes/${pinObj.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ isActive: !pinObj.isActive }),
    });
    await onRefreshData();
  };

  const handleDeletePincode = async (pinObj: ServicePincode) => {
    const res = await fetch(`/api/admin/pincodes/${pinObj.id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      if (editingPinId === pinObj.id) setEditingPinId(null);
      setPinMsg(`Deleted pincode ${pinObj.pincode}.`);
      await onRefreshData();
    }
  };

  // --- Overview Logo & PIN ---
  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveLogoSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg('');
    try {
      const payload: { logoDataUrl?: string } = {};
      if (logoPreview !== settings.logoUrl) {
        payload.logoDataUrl = logoPreview;
      }
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsMsg(data.error || 'Could not update store logo.');
        return;
      }
      onSettingsUpdated(data.settings);
      void syncPwaAppIcons(data.settings?.logoUrl);
      setSettingsMsg('Store logo & PWA home screen app icon synced live!');
    } catch {
      setSettingsMsg('Network error saving logo.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg('');
    const res = await fetch('/api/admin/change-pin', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ newPin: newAdminPin }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSettingsMsg(data.error || 'Failed to update PIN.');
      return;
    }
    setNewAdminPin('');
    setSettingsMsg('Admin PIN updated securely.');
  };

  const handleDownloadBackup = async () => {
    if (!adminToken) return;
    setBackupLoading(true);
    setBackupMsg('');
    setBackupError('');
    try {
      const res = await fetch('/api/admin/backup', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        setBackupError(data.error || 'Could not generate store backup.');
        return;
      }

      const dateStr = new Date().toISOString().slice(0, 10);
      const filename = `ravi-mobile-backup-${dateStr}.json`;
      const jsonBlob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const objectUrl = URL.createObjectURL(jsonBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

      const counts = data.counts || {};
      setBackupMsg(
        `Backup downloaded (${filename}): ${counts.products ?? 0} Products, ${counts.orders ?? 0} Orders, ${counts.customers ?? 0} Customers/Cards, ${counts.product_reviews ?? 0} Reviews & Store Settings.`,
      );
    } catch {
      setBackupError('Network error while downloading store backup.');
    } finally {
      setBackupLoading(false);
    }
  };

  const triggerRestoreFromText = (
    rawText: string,
    sourceLabel: string,
    onSuccessClear?: () => void,
  ) => {
    setBackupMsg('');
    setBackupError('');

    const trimmed = rawText.trim();
    if (!trimmed) {
      setBackupError('Please select a backup file or paste backup JSON text first.');
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(trimmed);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        setBackupError('Invalid JSON backup: expected a store backup object.');
        return;
      }
      parsed = raw as Record<string, unknown>;
    } catch {
      setBackupError(
        'Could not parse JSON. Please check that the entire .json backup text was copied or selected cleanly.',
      );
      return;
    }

    const pCount = Array.isArray(parsed.products) ? parsed.products.length : 0;
    const oCount = Array.isArray(parsed.orders) ? parsed.orders.length : 0;
    const cCount = Array.isArray(parsed.customers)
      ? parsed.customers.length
      : Array.isArray(parsed.cards)
        ? parsed.cards.length
        : 0;
    const rCount = Array.isArray(parsed.product_reviews)
      ? parsed.product_reviews.length
      : Array.isArray(parsed.reviews)
        ? parsed.reviews.length
        : 0;
    const hasSettingsInFile = Boolean(
      parsed.store_settings || parsed.settings || parsed.banners,
    );

    if (
      pCount === 0 &&
      oCount === 0 &&
      cCount === 0 &&
      rCount === 0 &&
      !hasSettingsInFile
    ) {
      setBackupError(
        'This JSON does not appear to contain any Ravi Mobile & Electronic store data.',
      );
      return;
    }

    setConfirmDialog({
      heading: 'Restore Store from Backup?',
      title: `${sourceLabel} (${pCount} Products, ${oCount} Orders, ${cCount} Cards, ${rCount} Reviews)`,
      detail:
        'Warning: Matching products, orders, customer QR cards, reviews, delivery PINs, banners, and store settings in Supabase will be restored/updated from this backup. Consider downloading a fresh backup first.',
      confirmLabel: 'Yes, Restore Backup',
      busyLabel: 'Restoring...',
      tone: 'warning',
      onConfirm: async () => {
        setRestoreLoading(true);
        setBackupError('');
        try {
          const res = await fetch('/api/admin/restore', {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify(parsed),
          });
          const data = await res.json();
          if (!res.ok) {
            setBackupError(data.error || 'Failed to restore store backup.');
            return;
          }
          if (data.settings) {
            onSettingsUpdated(data.settings);
            void syncPwaAppIcons(data.settings?.logoUrl);
          }
          if (data.categoryTaxonomy) {
            onTaxonomyUpdated(data.categoryTaxonomy);
          }
          await onRefreshData();
          if (adminToken) {
            void fetchAnalytics(analyticsRange, adminToken);
            void fetchCustomers(cardSearch, adminToken);
          }
          onSuccessClear?.();

          const r = data.restored || {};
          setBackupMsg(
            `Store restored cleanly from ${sourceLabel}! (${r.products ?? 0} Products, ${r.orders ?? 0} Orders, ${r.customers ?? 0} Cards/Customers, ${r.product_reviews ?? 0} Reviews${r.settingsRestored ? ', Settings & Banners' : ''}).`,
          );
        } catch {
          setBackupError('Network error while restoring backup.');
        } finally {
          setRestoreLoading(false);
        }
      },
    });
  };

  const handleRestoreFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      triggerRestoreFromText(text, file.name);
    } catch {
      setBackupError(
        'Could not read the selected file. Try using the "Or Paste Backup JSON Text" option below.',
      );
    }
  };

  const handleRestorePastedJson = () => {
    triggerRestoreFromText(pastedBackupJson, 'Pasted Backup JSON', () => {
      setPastedBackupJson('');
    });
  };

  const handleSaveFeaturedLimit = async (
    e?: React.FormEvent,
    overrideValue?: number,
  ) => {
    if (e) e.preventDefault();
    const limitValue = normalizeFeaturedProductsLimit(
      overrideValue ?? featuredLimitInput,
    );
    setFeaturedLimitInput(String(limitValue));
    setSavingFeaturedLimit(true);
    setFeaturedLimitMsg('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ featuredProductsLimit: limitValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeaturedLimitMsg(
          data.error || 'Could not update Featured Store Arrivals display limit.',
        );
        return;
      }
      onSettingsUpdated(data.settings);
      setFeaturedLimitMsg(
        `Saved! Home screen "Featured Store Arrivals" now shows up to ${limitValue} products.`,
      );
    } catch {
      setFeaturedLimitMsg('Network error saving display limit.');
    } finally {
      setSavingFeaturedLimit(false);
    }
  };

  const handleSaveStoreCardDiscount = async (
    e?: React.FormEvent,
    overrideValue?: number,
  ) => {
    if (e) e.preventDefault();
    const discountValue = normalizeStoreCardDiscountPercent(
      overrideValue ?? storeCardDiscountInput,
    );
    setStoreCardDiscountInput(String(discountValue));
    setSavingCardDiscount(true);
    setCardDiscountMsg('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ storeCardDiscountPercent: discountValue }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCardDiscountMsg(
          data.error || 'Could not update Store Card discount %.',
        );
        return;
      }
      onSettingsUpdated(data.settings);
      setCardDiscountMsg(
        `Saved! All product cards & detail pages now display ${discountValue}% Store Card Off.`,
      );
    } catch {
      setCardDiscountMsg('Network error saving Store Card discount.');
    } finally {
      setSavingCardDiscount(false);
    }
  };

  const currentSubcategories =
    categoryTaxonomy.find((c) => c.category === category)?.subcategories ?? [];
  const smartFields = getCategoryAttributeFields(category);
  const maxChartRev = Math.max(
    1,
    ...(analytics?.series.map((s) => s.revenue) ?? [1]),
  );

  const highRiskCount = orders.filter(
    (o) => o.fraudAnalysis?.riskLevel === 'High Risk Alert',
  ).length;
  const displayedOrders =
    orderRiskFilter === 'high-risk'
      ? orders.filter((o) => o.fraudAnalysis?.riskLevel === 'High Risk Alert')
      : orders;

  const ADMIN_BOTTOM_TABS: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'card', label: 'Users & QR', icon: CreditCard },
    {
      id: 'order-delivery',
      label: 'Order & Delivery',
      icon: Truck,
      badge: orders.length,
    },
    { id: 'category-campaign', label: 'Category & Campaign', icon: Layers },
    { id: 'ai-product', label: 'Add Product with AI', icon: Sparkles },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ravi Mobile & Electronic Admin Panel"
    >
      <div className="w-full max-w-5xl h-full sm:h-[92vh] bg-white dark:bg-slate-950 sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Admin Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <StoreLogo logoUrl={settings.logoUrl} sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Ravi Mobile Admin Command
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Owner Dashboard · Pondi Kala (7999697974)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {adminToken && (
              <button
                type="button"
                onClick={() => {
                  setPasscode('');
                  setPasscodeToken(null);
                  setPin('');
                  setAuthError('');
                  setFailedAuthAttempts(0);
                  onLogout();
                }}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-rose-600 inline-flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Lock</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Admin Panel"
              className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Order Alert Banner */}
        {adminToken && latestAlertOrder && (
          <div className="px-4 py-2 bg-amber-500 text-slate-950 flex items-center justify-between gap-2 text-xs font-bold shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <BellRing className="w-4 h-4 shrink-0 animate-bounce" />
              <span className="truncate">
                New Order! {latestAlertOrder.orderNumber} ·{' '}
                {latestAlertOrder.customerName} · ₹
                {latestAlertOrder.totalAmount.toLocaleString('en-IN')}
                {latestAlertOrder.fraudAnalysis?.riskLevel ===
                  'High Risk Alert' && ' · ⚠️ High Risk'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('order-delivery');
                  onDismissAlert();
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-950 text-white whitespace-nowrap"
              >
                Open
              </button>
              <button
                type="button"
                onClick={onDismissAlert}
                aria-label="Dismiss alert"
                className="p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {!adminToken ? (
          <div className="flex-1 flex items-center justify-center p-6">
            {!passcodeToken ? (
              <form
                onSubmit={handleVerifyPasscode}
                className="w-full max-w-sm p-6 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-center"
              >
                <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-blue-700 text-amber-400 mx-auto flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Owner Verification · Step 1/2
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    Security Passcode Check
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Enter your secondary owner passcode to proceed to PIN login.
                  </p>
                </div>
                <div className="relative">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete="off"
                    autoFocus
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter Secret Passcode"
                    className="w-full h-11 pl-4 pr-11 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center text-sm font-mono tracking-wider text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPasscode ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {authError && (
                  <p className="text-xs font-medium text-rose-600">{authError}</p>
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-600 text-white text-sm font-semibold transition-colors"
                >
                  {authLoading ? 'Verifying Passcode...' : 'Verify & Continue'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleAdminLogin}
                className="w-full max-w-sm p-6 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-center"
              >
                <div className="w-12 h-12 rounded-2xl bg-rose-600 text-white mx-auto flex items-center justify-center">
                  <Lock className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Owner Verification · Step 2/2
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    Admin PIN Verification
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Passcode verified. Enter your store PIN to unlock the dashboard.
                  </p>
                </div>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter Store PIN"
                  className="w-full h-11 px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center text-lg font-mono tracking-[0.4em] text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
                {authError && (
                  <p className="text-xs font-medium text-rose-600">{authError}</p>
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
                >
                  {authLoading ? 'Verifying PIN...' : 'Unlock Admin Panel'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Scrollable Admin Workspace */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {/* ============================================================
                  TAB 1: OVERVIEW (Analytics, Quick KPIs, Logo & Security)
                 ============================================================ */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-rose-600" />
                        <span>Total Products</span>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                        {analytics?.totalProducts ?? products.length}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                        <span>Active QR Cards</span>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                        {analytics?.activeQrCardsCount ??
                          analytics?.loyaltyUsersCount ??
                          1}
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Active Pincodes</span>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                        {analytics?.activePincodes ??
                          pincodes.filter((p) => p.isActive).length}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('card')}
                      className="p-4 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-left flex flex-col justify-between hover:bg-slate-800 transition-colors"
                    >
                      <div className="text-xs text-amber-300 font-semibold flex items-center gap-1.5">
                        <QrCode className="w-4 h-4" />
                        <span>QR &amp; Wallet</span>
                      </div>
                      <div className="text-sm font-extrabold mt-1">
                        Open Card Controller
                      </div>
                    </button>
                  </div>

                  {/* Sales & Revenue Growth Analytics */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          Sales &amp; Revenue Growth Analytics
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Online orders and counter QR sales combined
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                        {(['7D', '30D', '6M', '1Y'] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setAnalyticsRange(r)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                              analyticsRange === r
                                ? 'bg-blue-700 text-white'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Revenue ({analyticsRange})
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                          ₹
                          {(analytics?.totalRevenue ?? 0).toLocaleString(
                            'en-IN',
                          )}
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Total Orders ({analyticsRange})
                        </div>
                        <div className="text-2xl font-extrabold text-blue-700 dark:text-blue-400 mt-1">
                          {analytics?.ordersCount ?? 0}
                        </div>
                      </div>
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          QR Discounts ({analyticsRange})
                        </div>
                        <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1">
                          ₹
                          {(analytics?.qrDiscountsGiven ?? 0).toLocaleString(
                            'en-IN',
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span>Growth Chart ({analyticsRange})</span>
                        {analyticsLoading && <span>Updating...</span>}
                      </div>
                      <div className="h-44 flex items-end justify-between gap-2 pt-6">
                        {(analytics?.series ?? []).map((pt, idx) => {
                          const heightPct = Math.max(
                            8,
                            Math.round((pt.revenue / maxChartRev) * 100),
                          );
                          return (
                            <div
                              key={`${pt.label}-${idx}`}
                              className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 min-w-0"
                            >
                              <span className="text-[10px] font-mono font-semibold tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-full">
                                {pt.revenue > 0
                                  ? `₹${Math.round(pt.revenue / 100) / 10}k`
                                  : '₹0'}
                              </span>
                              <div className="w-full max-w-[44px] flex-1 flex items-end">
                                <div
                                  style={{ height: `${heightPct}%` }}
                                  title={`${pt.label}: ₹${pt.revenue.toLocaleString('en-IN')} (${pt.count} orders)`}
                                  className="w-full rounded-t-xl bg-gradient-to-t from-blue-700 to-rose-600 transition-all duration-300"
                                />
                              </div>
                              <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400 truncate max-w-full">
                                {pt.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Store Logo Uploader & Change PIN */}
                  <div className="grid lg:grid-cols-2 gap-4">
                    <form
                      onSubmit={handleSaveLogoSettings}
                      className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Store Logo Uploader &amp; Identity
                      </h3>
                      <div className="flex flex-wrap items-center gap-4">
                        <StoreLogo logoUrl={logoPreview} sizeClass="w-16 h-16" />
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                            <ImagePlus className="w-4 h-4" />
                            <span>Upload Logo</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handleLogoFileChange}
                              className="hidden"
                            />
                          </label>
                          {logoPreview && (
                            <button
                              type="button"
                              onClick={() => setLogoPreview('')}
                              className="h-10 px-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
                            >
                              Reset Default RM
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Uploaded store logo automatically updates the Header, Digital QR Card, and Phone Home Screen (PWA) Install Icon.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingSettings}
                          className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          {savingSettings ? 'Saving...' : 'Save & Sync App Icon'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void syncPwaAppIcons(logoPreview);
                            setSettingsMsg('PWA app icon & favicon synced with preview logo!');
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>Sync App Icon</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('category-campaign')}
                          className="min-h-[40px] px-3.5 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Repair &amp; 9:16 Video Settings</span>
                        </button>
                      </div>
                    </form>

                    <form
                      onSubmit={handleChangePin}
                      className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-amber-500" />
                        <span>Shop Security &amp; Admin PIN</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Update the 4–8 digit PIN used to unlock Admin Command
                        (Default: 7974).
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          inputMode="numeric"
                          minLength={4}
                          maxLength={8}
                          required
                          value={newAdminPin}
                          onChange={(e) =>
                            setNewAdminPin(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="New 4-8 Digit PIN"
                          className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
                        >
                          Update PIN
                        </button>
                      </div>
                      {settingsMsg && (
                        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                          {settingsMsg}
                        </p>
                      )}
                    </form>
                  </div>

                  {/* Featured Store Arrivals Display Limit Controller */}
                  <form
                    onSubmit={(e) => void handleSaveFeaturedLimit(e)}
                    className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="featured-limit-input"
                          className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
                        >
                          <Layers className="w-4 h-4 text-rose-600" />
                          <span>Featured Store Arrivals Display Limit</span>
                        </label>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Control how many products appear on the customer Home screen before the &quot;View All&quot; catalog button (Default: 12, max 500).
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold tabular-nums shrink-0">
                        Active: {normalizeFeaturedProductsLimit(settings.featuredProductsLimit)} products
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {[6, 12, 20, 50, 100].map((preset) => {
                        const isSelected =
                          Number(featuredLimitInput) === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={savingFeaturedLimit}
                            onClick={() => void handleSaveFeaturedLimit(undefined, preset)}
                            className={`h-9 px-3.5 rounded-xl text-xs font-bold border transition-colors tabular-nums ${
                              isSelected
                                ? 'bg-rose-600 border-rose-600 text-white shadow-xs'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-rose-500'
                            }`}
                          >
                            {preset} Products
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        id="featured-limit-input"
                        type="number"
                        min={1}
                        max={500}
                        required
                        value={featuredLimitInput}
                        onChange={(e) => setFeaturedLimitInput(e.target.value)}
                        placeholder="Enter limit (e.g. 12)"
                        className="w-36 h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={savingFeaturedLimit}
                        className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-rose-600 dark:hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition-colors"
                      >
                        {savingFeaturedLimit
                          ? 'Saving Limit...'
                          : 'Save Display Limit'}
                      </button>
                    </div>

                    {featuredLimitMsg && (
                      <p
                        className={`text-xs font-semibold ${
                          /error|could not/i.test(featuredLimitMsg)
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {featuredLimitMsg}
                      </p>
                    )}
                  </form>

                  {/* Store Card Offer Line Discount % Controller */}
                  <form
                    onSubmit={(e) => void handleSaveStoreCardDiscount(e)}
                    className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="store-card-discount-input"
                          className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
                        >
                          <BadgePercent className="w-4 h-4 text-emerald-600" />
                          <span>Store Card Discount % (Product Offer Line)</span>
                        </label>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Controls the Meesho-style &quot;with Store Card (% Card Off)&quot; offer price shown beneath selling price on every product card and detail page (0% to 50%, Default: 10%).
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold tabular-nums shrink-0">
                        Active: {normalizeStoreCardDiscountPercent(settings.storeCardDiscountPercent)}% Card Off
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {[5, 10, 15, 20, 25].map((preset) => {
                        const isSelected =
                          Number(storeCardDiscountInput) === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={savingCardDiscount}
                            onClick={() =>
                              void handleSaveStoreCardDiscount(undefined, preset)
                            }
                            className={`h-9 px-3.5 rounded-xl text-xs font-bold border transition-colors tabular-nums ${
                              isSelected
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                            }`}
                          >
                            {preset}% Off
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        id="store-card-discount-input"
                        type="number"
                        min={0}
                        max={50}
                        required
                        value={storeCardDiscountInput}
                        onChange={(e) =>
                          setStoreCardDiscountInput(e.target.value)
                        }
                        placeholder="e.g. 10"
                        className="w-36 h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={savingCardDiscount}
                        className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold transition-colors"
                      >
                        {savingCardDiscount
                          ? 'Saving...'
                          : 'Save Card Discount'}
                      </button>
                    </div>

                    {cardDiscountMsg && (
                      <p
                        className={`text-xs font-semibold ${
                          /error|could not/i.test(cardDiscountMsg)
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {cardDiscountMsg}
                      </p>
                    )}
                  </form>

                  {/* 1-Click Full Store Backup (.json) & Emergency Recovery */}
                  <div className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Database className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                          <span>1-Click Full Store Backup &amp; Restore</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Download a complete timestamped backup of all products, orders, customer QR cards, reviews, banners, delivery PINs &amp; store settings — or recover from a saved JSON file.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={backupLoading || restoreLoading}
                        onClick={() => void handleDownloadBackup()}
                        className="min-h-[42px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>
                          {backupLoading
                            ? 'Preparing Backup...'
                            : 'Download Store Backup (.json)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={backupLoading || restoreLoading}
                        onClick={() => restoreInputRef.current?.click()}
                        className="min-h-[42px] px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70 disabled:opacity-60 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>
                          {restoreLoading
                            ? 'Restoring Backup...'
                            : 'Restore from Backup (.json)'}
                        </span>
                      </button>

                      <input
                        ref={restoreInputRef}
                        type="file"
                        onChange={(e) => void handleRestoreFileChange(e)}
                        className="hidden"
                      />
                    </div>

                    {/* Direct Fallback: Paste Backup File Text Here */}
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <label
                        htmlFor="paste-backup-json-textarea"
                        className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                        <span>Or Paste Backup File Text Here</span>
                      </label>
                      <textarea
                        id="paste-backup-json-textarea"
                        rows={4}
                        value={pastedBackupJson}
                        onChange={(e) => setPastedBackupJson(e.target.value)}
                        placeholder='Open your backup .json file in any text viewer, copy all text, paste it here ({ "backupVersion": 1, ... }), and tap Restore from Text'
                        className="w-full p-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={
                            restoreLoading ||
                            backupLoading ||
                            !pastedBackupJson.trim()
                          }
                          onClick={handleRestorePastedJson}
                          className="min-h-[38px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            {restoreLoading ? 'Restoring...' : 'Restore from Text'}
                          </span>
                        </button>
                        {pastedBackupJson && (
                          <button
                            type="button"
                            onClick={() => setPastedBackupJson('')}
                            className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
                          >
                            Clear Text
                          </button>
                        )}
                      </div>
                    </div>

                    {backupMsg && (
                      <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{backupMsg}</span>
                      </div>
                    )}

                    {backupError && (
                      <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{backupError}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ============================================================
                  TAB 2: CARD (All-Access QR Card & Wallet Controller)
                 ============================================================ */}
              {activeTab === 'card' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <CreditCard className="w-5 h-5 text-rose-600" />
                        <span>All-Access QR Card &amp; Wallet Controller</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Manage customer wallets, points, 5%–25% discounts, block
                        cards, or issue new offline QR cards · Store Card Offer:{' '}
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {normalizeStoreCardDiscountPercent(settings.storeCardDiscountPercent)}% Card Off
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCardCameraActive((p) => !p)}
                        className="h-10 px-3.5 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Camera className="w-4 h-4" />
                        <span>
                          {cardCameraActive ? 'Stop Cam' : 'Scan QR'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNewCardForm((p) => !p)}
                        className="h-10 px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>New Card</span>
                      </button>
                    </div>
                  </div>

                  {cardCameraActive && (
                    <div className="rounded-2xl overflow-hidden bg-slate-900 aspect-video max-w-md relative">
                      <video
                        ref={cardVideoRef}
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                      <canvas ref={cardCanvasRef} className="hidden" />
                    </div>
                  )}

                  {showNewCardForm && (
                    <form
                      onSubmit={handleCreateCustomerCard}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-rose-200 dark:border-rose-900 space-y-3"
                    >
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Create Offline Customer QR Card
                      </div>
                      <div className="grid sm:grid-cols-4 gap-2.5">
                        <input
                          type="text"
                          required
                          value={newCustName}
                          onChange={(e) => setNewCustName(e.target.value)}
                          placeholder="Customer Name"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                        />
                        <input
                          type="tel"
                          required
                          maxLength={10}
                          value={newCustMobile}
                          onChange={(e) =>
                            setNewCustMobile(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder="10-Digit Mobile"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={newCustWallet}
                          onChange={(e) => setNewCustWallet(e.target.value)}
                          placeholder="Starting Wallet ₹"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={5}
                          max={25}
                          value={newCustTier}
                          onChange={(e) => setNewCustTier(e.target.value)}
                          placeholder="Discount % (5-25)"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                      >
                        Generate &amp; Issue QR Card
                      </button>
                    </form>
                  )}

                  {/* Search Bar */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (adminToken) void fetchCustomers(cardSearch, adminToken);
                    }}
                    className="flex items-center gap-2"
                  >
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={cardSearch}
                        onChange={(e) => setCardSearch(e.target.value)}
                        placeholder="Search Name, Username, Mobile, Address, or QR ID..."
                        className="w-full h-10 pl-10 pr-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Find
                    </button>
                  </form>

                  {cardMsg && (
                    <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs font-semibold text-blue-700 dark:text-blue-300">
                      {cardMsg}
                    </div>
                  )}

                  <div className="grid lg:grid-cols-12 gap-5">
                    {/* Customer List */}
                    <div className="lg:col-span-5 space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                      {customers.map((c) => {
                        const isSel = selectedCard?.id === c.id;
                        const blocked = c.isActive === false;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSelectedCard(c);
                              setManualTierPct(String(c.tierPercent || 5));
                              setOfflinePct(String(c.tierPercent || 5));
                              setResetPasswordInput('');
                              setCardMsg('');
                              setOfflineResult('');
                            }}
                            className={`w-full text-left p-3.5 rounded-2xl border transition-colors ${
                              isSel
                                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-600'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                {c.name}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  blocked
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {blocked ? 'BLOCKED' : `${c.tierPercent}% OFF`}
                              </span>
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                              {c.qrId} · +91 {c.mobile}
                              {c.username ? ` · @${c.username}` : ''}
                            </div>
                            {c.address && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {c.address}
                              </div>
                            )}
                            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1 tabular-nums">
                              Wallet: ₹{(c.walletBalance ?? 0).toLocaleString('en-IN')} ·{' '}
                              {c.points} pts
                            </div>
                          </button>
                        );
                      })}
                      {customers.length === 0 && (
                        <div className="p-6 text-center text-xs text-slate-500 rounded-2xl border border-slate-200 dark:border-slate-800">
                          No matching customer cards found.
                        </div>
                      )}
                    </div>

                    {/* Selected Customer Full Controller */}
                    <div className="lg:col-span-7">
                      {selectedCard ? (
                        <div className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-xs font-mono font-bold text-blue-700 dark:text-blue-400">
                                {selectedCard.qrId} · +91 {selectedCard.mobile}
                                {selectedCard.username
                                  ? ` · @${selectedCard.username}`
                                  : ''}
                              </div>
                              <h4 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                                {selectedCard.name}
                              </h4>
                              <div className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1">
                                <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                <span>
                                  {selectedCard.address ||
                                    'Address not provided (legacy/offline card)'}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {selectedCard.visitsCount} Visits · Total Savings ₹
                                {selectedCard.totalSavings.toLocaleString('en-IN')}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateCustomerCard(
                                    selectedCard.id,
                                    { isActive: selectedCard.isActive === false },
                                    selectedCard.isActive === false
                                      ? `${selectedCard.qrId} Activated!`
                                      : `${selectedCard.qrId} Blocked!`,
                                  )
                                }
                                className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                                  selectedCard.isActive === false
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-amber-500 text-slate-950'
                                }`}
                              >
                                {selectedCard.isActive === false ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Activate</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Block</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleRequestDeleteCustomer(selectedCard)
                                }
                                className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete User</span>
                              </button>
                            </div>
                          </div>

                          {/* Wallet & Points Controls */}
                          <div className="grid sm:grid-cols-2 gap-4 tabular-nums">
                            <div className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                  <Wallet className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                                  <span>Wallet Balance</span>
                                </span>
                                <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                                  ₹
                                  {(
                                    selectedCard.walletBalance ?? 0
                                  ).toLocaleString('en-IN')}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={walletInput}
                                  onChange={(e) => setWalletInput(e.target.value)}
                                  className="w-20 h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateCustomerCard(
                                      selectedCard.id,
                                      {
                                        walletDelta:
                                          Math.abs(Number(walletInput)) || 0,
                                      },
                                      `Added ₹${walletInput} to wallet.`,
                                    )
                                  }
                                  className="flex-1 h-9 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                                >
                                  + Add ₹
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateCustomerCard(
                                      selectedCard.id,
                                      {
                                        walletDelta: -(
                                          Math.abs(Number(walletInput)) || 0
                                        ),
                                      },
                                      `Deducted ₹${walletInput} from wallet.`,
                                    )
                                  }
                                  className="flex-1 h-9 rounded-lg bg-rose-600 text-white text-xs font-bold"
                                >
                                  - Deduct
                                </button>
                              </div>
                            </div>

                            <div className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                  <Award className="w-4 h-4 text-amber-500" />
                                  <span>Reward Points</span>
                                </span>
                                <span className="text-base font-extrabold text-slate-900 dark:text-white">
                                  {selectedCard.points} pts
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={pointsInput}
                                  onChange={(e) => setPointsInput(e.target.value)}
                                  className="w-20 h-9 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateCustomerCard(
                                      selectedCard.id,
                                      {
                                        pointsDelta:
                                          Math.abs(Number(pointsInput)) || 0,
                                      },
                                      `Added ${pointsInput} points.`,
                                    )
                                  }
                                  className="flex-1 h-9 rounded-lg bg-blue-700 text-white text-xs font-bold"
                                >
                                  + Add
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateCustomerCard(
                                      selectedCard.id,
                                      {
                                        pointsDelta: -(
                                          Math.abs(Number(pointsInput)) || 0
                                        ),
                                      },
                                      `Deducted ${pointsInput} points.`,
                                    )
                                  }
                                  className="flex-1 h-9 rounded-lg bg-slate-700 text-white text-xs font-bold"
                                >
                                  - Deduct
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Manual Discount Tier Override (5%-25%) */}
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                Manual QR Discount Override (5%–25%)
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Current active profit discount:{' '}
                                {selectedCard.tierPercent}%
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={5}
                                max={25}
                                value={manualTierPct}
                                onChange={(e) => setManualTierPct(e.target.value)}
                                className="w-20 h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-center text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateCustomerCard(
                                    selectedCard.id,
                                    {
                                      tierPercent: Number(manualTierPct) || 5,
                                    },
                                    `Discount % updated to ${manualTierPct}%`,
                                  )
                                }
                                className="h-9 px-3.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold"
                              >
                                Set %
                              </button>
                            </div>
                          </div>

                          {/* Reset Customer Password */}
                          <form
                            onSubmit={handleResetCustomerPassword}
                            className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5"
                          >
                            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                              <span>
                                Reset Customer Login Password (min 4 chars)
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <input
                                  type={showResetPassword ? 'text' : 'password'}
                                  minLength={4}
                                  required
                                  value={resetPasswordInput}
                                  onChange={(e) =>
                                    setResetPasswordInput(e.target.value)
                                  }
                                  placeholder="Enter new simple password..."
                                  className="w-full h-9 pl-3 pr-9 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowResetPassword((prev) => !prev)
                                  }
                                  aria-label={
                                    showResetPassword
                                      ? 'Hide password'
                                      : 'Show password'
                                  }
                                  className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                >
                                  {showResetPassword ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <button
                                type="submit"
                                disabled={resettingPassword}
                                className="h-9 px-3.5 rounded-lg bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-600 text-white text-xs font-bold whitespace-nowrap"
                              >
                                {resettingPassword
                                  ? 'Updating...'
                                  : 'Reset Password'}
                              </button>
                            </div>
                          </form>

                          {/* Counter QR Billing */}
                          <form
                            onSubmit={handleApplyOfflineSale}
                            className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
                          >
                            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <QrCode className="w-4 h-4 text-rose-600" />
                              <span>Counter QR Billing for {selectedCard.qrId}</span>
                            </div>
                            <input
                              type="text"
                              value={offlineItemTitle}
                              onChange={(e) => setOfflineItemTitle(e.target.value)}
                              placeholder="Item Name (e.g., Redmi 13C / Solar Bulb)"
                              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                            />
                            <div className="grid grid-cols-2 gap-2.5">
                              <input
                                type="number"
                                min={1}
                                required
                                value={offlineAmount}
                                onChange={(e) => setOfflineAmount(e.target.value)}
                                placeholder="Bill Amount ₹"
                                className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                              />
                              <input
                                type="number"
                                min={5}
                                max={25}
                                required
                                value={offlinePct}
                                onChange={(e) => setOfflinePct(e.target.value)}
                                placeholder="Discount %"
                                className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <button
                              type="submit"
                              className="w-full h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                            >
                              Apply QR Discount &amp; Record Counter Sale
                            </button>
                            {offlineResult && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                  {offlineResult}
                                </p>
                                {lastOfflineOrder && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInvoiceEditMode(false);
                                      setInvoiceAutoPrint(false);
                                      setInvoiceOrder(lastOfflineOrder);
                                    }}
                                    className="h-8 px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>View / Print Bill</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </form>
                        </div>
                      ) : (
                        <div className="p-10 text-center rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                          Select a customer QR card or scan one to manage Wallet,
                          Points, Discount %, and Counter Billing.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  TAB 3: ORDER & DELIVERY (Live Orders, AI Fraud Shield & Pincodes)
                 ============================================================ */}
              {activeTab === 'order-delivery' && (
                <div className="space-y-8">
                  {/* Live Orders & AI Fraud Shield */}
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                          <span>Live Orders &amp; AI Fraud Shield</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Flags suspicious orders, offers one-tap Verify Call, and
                          updates customer delivery tracker live
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setOrderRiskFilter('all')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                            orderRiskFilter === 'all'
                              ? 'bg-blue-700 text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          All ({orders.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrderRiskFilter('high-risk')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                            orderRiskFilter === 'high-risk'
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          High Risk ({highRiskCount})
                        </button>
                      </div>
                    </div>

                    {orderActionMsg && (
                      <div className="px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-semibold text-blue-700 dark:text-blue-300">
                        {orderActionMsg}
                      </div>
                    )}

                    {displayedOrders.length === 0 ? (
                      <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
                        No matching orders found.
                      </div>
                    ) : (
                      displayedOrders.map((ord) => {
                        const fraud = ord.fraudAnalysis;
                        const isHighRisk =
                          fraud?.riskLevel === 'High Risk Alert';
                        const isCancelled = ord.status === 'Cancelled';

                        return (
                          <div
                            key={ord.id}
                            className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${
                              isHighRisk
                                ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900'
                                : isCancelled
                                  ? 'bg-amber-50/50 dark:bg-amber-950/10 border-amber-300/80 dark:border-amber-900/60'
                                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                                    {ord.orderNumber} · {ord.paymentMethod}
                                  </span>

                                  <span
                                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                                      isHighRisk
                                        ? 'bg-rose-600 text-white shadow-xs'
                                        : 'bg-emerald-600 text-white'
                                    }`}
                                  >
                                    {isHighRisk ? (
                                      <AlertTriangle className="w-3 h-3" />
                                    ) : (
                                      <ShieldCheck className="w-3 h-3" />
                                    )}
                                    <span>
                                      {isHighRisk
                                        ? `High Risk Alert (Risk ${fraud?.score ?? 0}%)`
                                        : `${fraud?.riskLevel || 'Safe'} (Risk ${fraud?.score ?? 0}%)`}
                                    </span>
                                  </span>

                                  {isCancelled && (
                                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1">
                                      <Ban className="w-3 h-3" />
                                      <span>Cancelled</span>
                                    </span>
                                  )}

                                  {isHighRisk && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRequestDeleteOrder(ord)
                                      }
                                      className="px-2.5 py-0.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Delete High Risk Order</span>
                                    </button>
                                  )}
                                </div>

                                <div className="text-sm font-bold text-slate-900 dark:text-white">
                                  {ord.customerName} (+91 {ord.mobile})
                                </div>
                                <div className="text-xs text-slate-600 dark:text-slate-400">
                                  {ord.address} · {ord.villageName} (
                                  {ord.pincode})
                                </div>
                                {ord.items.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-[11px] text-slate-700 dark:text-slate-300">
                                    {ord.items.map((item, idx) => (
                                      <span key={`${item.productId}-${idx}`}>
                                        {item.title} × {item.quantity}
                                        {item.selectedColor
                                          ? ` (${item.selectedColor})`
                                          : ''}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="text-right tabular-nums space-y-1">
                                <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                                  ₹{ord.totalAmount.toLocaleString('en-IN')}
                                </div>
                                {ord.qrCodeUsed && (
                                  <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                                    QR: {ord.qrCodeUsed} (-₹
                                    {ord.qrDiscountAmount})
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInvoiceEditMode(true);
                                      setInvoiceAutoPrint(false);
                                      setInvoiceOrder(ord);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>View / Edit Bill</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setInvoiceEditMode(false);
                                      setInvoiceAutoPrint(true);
                                      setInvoiceOrder(ord);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>Print Bill</span>
                                  </button>
                                  <a
                                    href={`tel:+91${ord.mobile}`}
                                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                                  >
                                    <PhoneCall className="w-3 h-3 text-emerald-600" />
                                    <span>Verify Call</span>
                                  </a>
                                  <button
                                    type="button"
                                    disabled={scanningOrderId === ord.id}
                                    onClick={() => void handleAiFraudScan(ord.id)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Sparkles className="w-3 h-3 text-amber-400" />
                                    <span>
                                      {scanningOrderId === ord.id
                                        ? 'Scanning...'
                                        : 'AI Deep Scan'}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {fraud && fraud.reasons.length > 0 && (
                              <div className="text-xs text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2">
                                <span className="font-semibold">
                                  AI Fraud Shield:{' '}
                                </span>
                                {fraud.reasons.join(' · ')}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {ORDER_STATUS_STEPS.map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      void handleUpdateOrderStatus(ord.id, st)
                                    }
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                      ord.status === st
                                        ? 'bg-blue-700 text-white'
                                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={
                                    isCancelled ||
                                    cancellingOrderId === ord.id
                                  }
                                  onClick={() => void handleCancelOrder(ord)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                                    isCancelled
                                      ? 'bg-amber-200 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 cursor-not-allowed'
                                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                                  }`}
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>
                                    {cancellingOrderId === ord.id
                                      ? 'Cancelling...'
                                      : isCancelled
                                        ? 'Cancelled'
                                        : 'Cancel Order'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete order ${ord.orderNumber}`}
                                  onClick={() => handleRequestDeleteOrder(ord)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Order</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Single-by-Single Pincode Manager */}
                  <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <form
                      onSubmit={handleAddPincode}
                      className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-rose-600" />
                        <span>Delivery PIN Code, Charge &amp; Time Manager</span>
                      </h3>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={newPin}
                          onChange={(e) =>
                            setNewPin(
                              normalizePincode(e.target.value).replace(
                                /\D/g,
                                '',
                              ),
                            )
                          }
                          placeholder="6-Digit PIN (e.g. 484774)"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={newVillage}
                          onChange={(e) => setNewVillage(e.target.value)}
                          placeholder="Area Name (Optional)"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                        />
                        <select
                          value={newDistrict}
                          onChange={(e) =>
                            setNewDistrict(
                              e.target.value as 'Shahdol' | 'Umaria',
                            )
                          }
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                        >
                          <option value="Shahdol">Shahdol</option>
                          <option value="Umaria">Umaria</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          value={newDeliveryCharge}
                          onChange={(e) => setNewDeliveryCharge(e.target.value)}
                          placeholder="Delivery Charge ₹ (0 = Free)"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          list="rme-delivery-time-presets"
                          value={newEstimatedTime}
                          onChange={(e) => setNewEstimatedTime(e.target.value)}
                          placeholder="Est. Delivery Time (e.g. 1-2 Days)"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                        />
                      </div>
                      <datalist id="rme-delivery-time-presets">
                        <option value="Same Day / 2-4 Hours" />
                        <option value="Same Day Delivery" />
                        <option value="Within 24 Hours" />
                        <option value="1-2 Days" />
                        <option value="2-3 Days" />
                      </datalist>
                      {pinMsg && (
                        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                          {pinMsg}
                        </p>
                      )}
                      <button
                        type="submit"
                        className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Pincode</span>
                      </button>
                    </form>

                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {pincodes.map((p) => {
                        const isEditing = editingPinId === p.id;
                        return (
                          <div
                            key={p.id}
                            className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                          >
                            {isEditing ? (
                              <div className="space-y-2.5">
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={editPinCode}
                                    onChange={(e) =>
                                      setEditPinCode(
                                        normalizePincode(
                                          e.target.value,
                                        ).replace(/\D/g, ''),
                                      )
                                    }
                                    placeholder="6-Digit PIN"
                                    className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                                  />
                                  <input
                                    type="text"
                                    value={editVillage}
                                    onChange={(e) =>
                                      setEditVillage(e.target.value)
                                    }
                                    placeholder="Area Name (Optional)"
                                    className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                                  />
                                  <select
                                    value={editDistrict}
                                    onChange={(e) =>
                                      setEditDistrict(
                                        e.target.value as 'Shahdol' | 'Umaria',
                                      )
                                    }
                                    className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                                  >
                                    <option value="Shahdol">Shahdol</option>
                                    <option value="Umaria">Umaria</option>
                                  </select>
                                  <input
                                    type="number"
                                    min={0}
                                    value={editDeliveryCharge}
                                    onChange={(e) =>
                                      setEditDeliveryCharge(e.target.value)
                                    }
                                    placeholder="Charge ₹ (0 = Free)"
                                    className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                                  />
                                </div>
                                <input
                                  type="text"
                                  list="rme-delivery-time-presets"
                                  value={editEstimatedTime}
                                  onChange={(e) =>
                                    setEditEstimatedTime(e.target.value)
                                  }
                                  placeholder="Estimated Delivery Time (e.g. Same Day / 2-4 Hours)"
                                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingPinId(null)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingPinEdit}
                                    onClick={() => void handleSaveEditPincode(p)}
                                    className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold"
                                  >
                                    {savingPinEdit ? 'Saving...' : 'Save Changes'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-slate-900 dark:text-white font-mono truncate">
                                    {p.pincode}
                                    {p.villageName &&
                                    p.villageName !== 'Local Service Area'
                                      ? ` · ${p.villageName}`
                                      : ''}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400">
                                    Dist. {p.district} ·{' '}
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      {p.deliveryCharge === 0
                                        ? 'FREE Delivery'
                                        : `₹${p.deliveryCharge} Delivery`}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-blue-700 dark:text-blue-400 font-medium flex items-center gap-1 mt-0.5">
                                    <Clock className="w-3 h-3 shrink-0" />
                                    <span>
                                      {p.estimatedDeliveryTime ||
                                        DEFAULT_ESTIMATED_DELIVERY_TIME}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startEditPincode(p)}
                                    aria-label={`Edit pincode ${p.pincode}`}
                                    className="p-2 rounded-xl text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePincode(p)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                                      p.isActive
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    {p.isActive ? 'Active' : 'Inactive'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeletePincode(p)}
                                    aria-label={`Delete pincode ${p.pincode}`}
                                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  TAB 4: CATEGORY & CAMPAIGN
                 ============================================================ */}
              {activeTab === 'category-campaign' && (
                <div className="space-y-8">
                  {/* Offer Ticker (Schedule & Text), Hero Banner, Refer & Earn, QR Tiers */}
                  <form
                    onSubmit={handleSaveCampaignSettings}
                    className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6"
                  >
                    {/* Top Marquee Offer Controller */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Megaphone className="w-4 h-4 text-rose-600" />
                          <span>Top Marquee Offer Controller</span>
                        </label>
                        <div className="flex items-center gap-2.5">
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tickerEnabled}
                              onChange={(e) => setTickerEnabled(e.target.checked)}
                              className="rounded text-rose-600"
                            />
                            <span>Ticker ON</span>
                          </label>
                          <button
                            type="button"
                            onClick={handleRequestDeleteOfferBanner}
                            className="h-8 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete Offer Banner</span>
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={tickerText}
                        onChange={(e) => setTickerText(e.target.value)}
                        className="w-full p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                      />
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1 flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>Schedule Start (Optional)</span>
                          </label>
                          <input
                            type="datetime-local"
                            value={offerStart}
                            onChange={(e) => setOfferStart(e.target.value)}
                            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1 flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>Schedule End (Optional)</span>
                          </label>
                          <input
                            type="datetime-local"
                            value={offerEnd}
                            onChange={(e) => setOfferEnd(e.target.value)}
                            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Hero Banner Image Controller */}
                    <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <ImagePlus className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                        <span>Home Hero Banner Image Controller</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        <img
                          src={
                            heroBannerPreview ||
                            '/src/assets/images/hero_electronics_store_1797186275158.jpg'
                          }
                          alt="Hero Banner Preview"
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-36 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload Hero Banner</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handleHeroBannerFileChange}
                              className="hidden"
                            />
                          </label>
                          {heroBannerPreview && (
                            <button
                              type="button"
                              onClick={handleRequestDeleteHeroBanner}
                              className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete Hero Banner</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Refer & Earn Reward Controller */}
                    <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Gift className="w-4 h-4 text-rose-600" />
                        <span>Refer &amp; Earn Reward Controller</span>
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Reward Type
                          </label>
                          <select
                            value={referralType}
                            onChange={(e) =>
                              setReferralType(
                                e.target.value === 'wallet' ? 'wallet' : 'points',
                              )
                            }
                            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                          >
                            <option value="points">Loyalty Points</option>
                            <option value="wallet">Wallet Cash (₹)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Referrer Bonus (
                            {referralType === 'wallet' ? '₹' : 'pts'})
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={referralReferrer}
                            onChange={(e) => setReferralReferrer(e.target.value)}
                            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Friend Signup Bonus (
                            {referralType === 'wallet' ? '₹' : 'pts'})
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={referralFriend}
                            onChange={(e) => setReferralFriend(e.target.value)}
                            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>

                    {/* QR Loyalty Tiers */}
                    <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                        <Award className="w-4 h-4 text-amber-500" />
                        <span>QR Loyalty Discount Tiers (5%–25%)</span>
                      </div>
                      <div className="space-y-2">
                        {loyaltyTiers.map((tier, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-3 gap-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                          >
                            <div>
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                Tier Name
                              </label>
                              <input
                                type="text"
                                value={tier.name}
                                onChange={(e) =>
                                  setLoyaltyTiers((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, name: e.target.value }
                                        : item,
                                    ),
                                  )
                                }
                                className="w-full h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                Discount % (5–25)
                              </label>
                              <input
                                type="number"
                                min={5}
                                max={25}
                                value={tier.percent}
                                onChange={(e) =>
                                  setLoyaltyTiers((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            percent: Number(e.target.value),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className="w-full h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                Min Visits
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={tier.minVisits}
                                onChange={(e) =>
                                  setLoyaltyTiers((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            minVisits: Number(e.target.value),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className="w-full h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {campaignMsg && (
                      <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {campaignMsg}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="min-h-[42px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold"
                    >
                      {savingSettings
                        ? 'Saving Campaigns...'
                        : 'Save All Campaign Settings'}
                    </button>
                  </form>

                  {/* Mobile Repairing Section & 9:16 Video Controller */}
                  <AdminRepairControlCard
                    adminToken={adminToken}
                    settings={settings}
                    onSettingsUpdated={onSettingsUpdated}
                  />

                  {/* Dynamic Sub-Category Manager */}
                  <div className="space-y-4">
                    <form
                      onSubmit={handleAddSubcategory}
                      className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <FolderPlus className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                          <span>Dynamic Sub-Category Manager</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Add or remove sub-categories across Mobiles,
                          Accessories, Fashion, Electronics &amp; Solar &amp; Kids
                          &amp; Toys
                        </p>
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3">
                        <select
                          value={newSubCategoryDept}
                          onChange={(e) =>
                            setNewSubCategoryDept(
                              e.target.value as MainCategory,
                            )
                          }
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                        >
                          {categoryTaxonomy.map((t) => (
                            <option key={t.category} value={t.category}>
                              {t.category}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          value={newSubCategoryName}
                          onChange={(e) =>
                            setNewSubCategoryName(e.target.value)
                          }
                          placeholder="e.g., Smart Ring / Solar Fan / Neckband"
                          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Sub-Category</span>
                        </button>
                      </div>
                      {categoryMsg && (
                        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                          {categoryMsg}
                        </p>
                      )}
                    </form>

                    <div className="grid sm:grid-cols-2 gap-4">
                      {categoryTaxonomy.map((dept) => (
                        <div
                          key={dept.category}
                          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                        >
                          <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                            {dept.category}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {dept.subcategories.map((sub) => (
                              <span
                                key={sub}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                              >
                                <span>{sub}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRemoveSubcategory(
                                      dept.category,
                                      sub,
                                    )
                                  }
                                  aria-label={`Remove ${sub}`}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Featured Product Order Manager */}
                  <div className="space-y-3">
                    <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Featured Product Order Manager ({products.length})
                    </h4>
                    <div className="space-y-2.5">
                      {products.map((prod) => (
                        <div
                          key={prod.id}
                          className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <ProductVisual
                              imageUrl={prod.imageUrl}
                              title={prod.title}
                              className="w-12 h-12 rounded-xl shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {prod.title}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {prod.category} · {prod.subcategory} · ₹
                                {prod.price.toLocaleString('en-IN')}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleFeatured(prod)}
                              className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                                prod.isFeatured
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                              }`}
                            >
                              <Pin className="w-3 h-3" />
                              <span>
                                {prod.isFeatured ? 'Pinned Top' : 'Pin Top'}
                              </span>
                            </button>

                            <input
                              type="number"
                              min={1}
                              defaultValue={prod.featuredPriority ?? 10}
                              onBlur={(e) => {
                                const val = Number(e.target.value);
                                if (
                                  val > 0 &&
                                  val !== prod.featuredPriority
                                ) {
                                  void handleUpdatePriority(prod, val);
                                }
                              }}
                              title="Display Priority (1 = First)"
                              className="w-14 h-8 px-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-center text-slate-900 dark:text-white"
                            />

                            <button
                              type="button"
                              onClick={() => handleStartEditProduct(prod)}
                              aria-label={`Edit ${prod.title}`}
                              className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRequestDeleteProduct(prod)}
                              aria-label={`Delete ${prod.title}`}
                              className="p-2 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  TAB 5: ADD PRODUCT WITH AI (One-Photo AI Auto-Manager)
                 ============================================================ */}
              {activeTab === 'ai-product' && (
                <form
                  onSubmit={handleSaveProduct}
                  className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-rose-600" />
                        <span>
                          {editingProductId
                            ? 'Edit Store Product (Live Supabase)'
                            : 'One-Photo AI Product Auto-Manager'}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {editingProductId
                          ? 'Modify title, pricing, category, stock or photo and save directly to Supabase'
                          : 'Upload 1 product photo & Gemini Vision auto-fills title, category, smart specs, MRP, selling price & QR discount %'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {compressingPhotos
                            ? 'Optimizing Photos...'
                            : `Upload Photos (${productImages.length}/5)`}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={compressingPhotos || productImages.length >= 5}
                          onChange={(e) => void handlePhotoSelect(e)}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={productImages.length === 0 || analyzing}
                        onClick={handleAiAnalyze}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {analyzing ? 'Analyzing...' : 'Auto-Fill with AI'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {productImages.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Uploaded Photos ({productImages.length}/5) · Auto-resized
                        &amp; compressed for fast loading
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                        {productImages.map((imgSrc, idx) => (
                          <div
                            key={`${idx}-${imgSrc.slice(0, 28)}`}
                            className="relative rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-1.5 space-y-1.5"
                          >
                            <div className="aspect-square w-full rounded-xl bg-slate-50 dark:bg-slate-900 overflow-hidden flex items-center justify-center">
                              <img
                                src={imgSrc}
                                alt={`Product angle ${idx + 1}`}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-1 px-0.5">
                              {idx === 0 ? (
                                <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400">
                                  Cover
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProductImages((prev) => {
                                      const next = [...prev];
                                      const [picked] = next.splice(idx, 1);
                                      return [picked, ...next];
                                    })
                                  }
                                  className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600"
                                >
                                  Set Cover
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setProductImages((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                                aria-label={`Remove photo ${idx + 1}`}
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Product Title (Hindi / English)
                      </label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g., Redmi Note 13 5G (8GB/128GB)"
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Department
                      </label>
                      <select
                        value={category}
                        onChange={(e) =>
                          setCategory(e.target.value as MainCategory)
                        }
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                      >
                        {categoryTaxonomy.map((t) => (
                          <option key={t.category} value={t.category}>
                            {t.category}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Sub-Category
                      </label>
                      <select
                        value={subcategory}
                        onChange={(e) => setSubcategory(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                      >
                        {currentSubcategories.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        QR Card Discount % (5–25)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={25}
                        required
                        value={qrDiscountPercent}
                        onChange={(e) => setQrDiscountPercent(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        MRP (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={mrp}
                        onChange={(e) => setMrp(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Selling Price (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Home Priority Order
                      </label>
                      <div className="flex items-center gap-2 h-10">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={isFeatured}
                            onChange={(e) => setIsFeatured(e.target.checked)}
                            className="rounded text-rose-600"
                          />
                          <span>Pin to Top</span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={featuredPriority}
                          onChange={(e) => setFeaturedPriority(e.target.value)}
                          title="Display Order (1 = First)"
                          className="w-16 h-10 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-center text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-xs font-bold text-blue-700 dark:text-blue-400">
                      Smart {category} Fields
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {smartFields.map((field) => (
                        <div key={field.key}>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            {field.label}
                          </label>
                          <input
                            type="text"
                            value={attributes[field.key] || ''}
                            onChange={(e) =>
                              setAttributes((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            placeholder={field.placeholder}
                            className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Product Color Variants (Optional)
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tap chips or type custom colors (comma-separated)
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          'Black',
                          'Blue',
                          'Red',
                          'Gold',
                          'Silver',
                          'White',
                          'Green',
                          'Grey',
                          'Rose Gold',
                        ].map((presetColor) => {
                          const selected = productColors.some(
                            (c) => c.toLowerCase() === presetColor.toLowerCase(),
                          );
                          return (
                            <button
                              key={presetColor}
                              type="button"
                              onClick={() =>
                                handleToggleProductColor(presetColor)
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                selected
                                  ? 'bg-blue-700 border-blue-700 text-white'
                                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                              }`}
                            >
                              {presetColor}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={colorDraftInput}
                          onChange={(e) => setColorDraftInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddColorFromInput();
                            }
                          }}
                          placeholder="Add custom colors e.g. Midnight Blue, Titanium Grey"
                          className="flex-1 h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={handleAddColorFromInput}
                          className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
                        >
                          Add Color
                        </button>
                      </div>

                      {productColors.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {productColors.map((col) => (
                            <span
                              key={col}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-semibold text-blue-800 dark:text-blue-200"
                            >
                              <span>{col}</span>
                              <button
                                type="button"
                                onClick={() => handleToggleProductColor(col)}
                                aria-label={`Remove color ${col}`}
                                className="hover:text-rose-600"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Description
                        </label>
                        <textarea
                          rows={2}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Hinglish product summary..."
                          className="w-full p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Spec Bullets (one per line)
                        </label>
                        <textarea
                          rows={2}
                          value={specsText}
                          onChange={(e) => setSpecsText(e.target.value)}
                          placeholder="5000mAh Battery&#10;1 Year Warranty"
                          className="w-full p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inStock}
                        onChange={(e) => setInStock(e.target.checked)}
                        className="rounded text-emerald-600"
                      />
                      <span>In Stock (Available for Customer Orders)</span>
                    </label>
                  </div>

                  {productMsg && (
                    <p
                      className={`text-xs font-semibold ${
                        /busy|failed|error|could not/i.test(productMsg)
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-blue-700 dark:text-blue-400'
                      }`}
                    >
                      {productMsg}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="submit"
                      disabled={savingProduct}
                      className="min-h-[44px] px-6 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {savingProduct
                          ? 'Saving...'
                          : editingProductId
                          ? 'Update Product in Supabase'
                          : 'Save Product to Store'}
                      </span>
                    </button>
                    {editingProductId && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const target = products.find(
                              (p) => p.id === editingProductId,
                            );
                            if (target) handleRequestDeleteProduct(target);
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Product</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetProductForm();
                            setProductMsg('');
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
                        >
                          Cancel Edit
                        </button>
                      </>
                    )}
                  </div>
                </form>
              )}
            </div>

            {/* EXACT 5-TAB ADMIN BOTTOM NAVIGATION BAR */}
            <nav
              aria-label="Admin Panel Navigation"
              className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-1.5 py-1.5 grid grid-cols-5 gap-1 shrink-0"
            >
              {ADMIN_BOTTOM_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-center transition-colors ${
                      isActive
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="relative">
                      <Icon className="w-4 h-4 sm:w-5 sm:h-5 mx-auto" />
                      {typeof tab.badge === 'number' && tab.badge > 0 && (
                        <span
                          className={`absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums ${
                            isActive
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-blue-700 text-white'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </div>
                    <span className="mt-1 text-[10px] sm:text-[11px] font-bold leading-tight line-clamp-1">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </>
        )}
      </div>

      <InvoiceModal
        order={invoiceOrder}
        logoUrl={settings.logoUrl}
        canEdit={Boolean(adminToken)}
        adminToken={adminToken}
        initialEditMode={invoiceEditMode}
        autoPrint={invoiceAutoPrint}
        onClose={() => {
          setInvoiceOrder(null);
          setInvoiceEditMode(false);
          setInvoiceAutoPrint(false);
        }}
        onBillSaved={(updatedOrder) => {
          setInvoiceOrder(updatedOrder);
          void onRefreshData();
        }}
      />

      {confirmDialog && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label={confirmDialog.heading || 'Confirm Action'}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  confirmDialog.tone === 'warning'
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600'
                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600'
                }`}
              >
                {confirmDialog.tone === 'warning' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <Trash2 className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {confirmDialog.heading ||
                    'Are you sure you want to delete this?'}
                </h4>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 break-words">
                  {confirmDialog.title}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {confirmDialog.detail}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`h-10 px-4 rounded-xl disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 ${
                  confirmDialog.tone === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {confirmDialog.tone === 'warning' ? (
                  <RotateCcw className="w-3.5 h-3.5" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {confirmBusy
                    ? confirmDialog.busyLabel || 'Deleting...'
                    : confirmDialog.confirmLabel || 'Yes, Delete'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
