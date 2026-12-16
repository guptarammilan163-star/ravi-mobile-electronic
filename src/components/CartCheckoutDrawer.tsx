import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_ESTIMATED_DELIVERY_TIME,
  findServiceablePincode,
  formatDeliveryAvailableMessage,
  getProductImages,
  normalizePincode,
  type Customer,
  type Order,
  type PaymentMethod,
  type Product,
  type ServicePincode,
  type ServicePincodeRule,
} from '../types.ts';
import { ProductVisual } from './ProductVisual.tsx';
import { QrCodeCanvas } from './QrCodeCanvas.tsx';

export interface CartItem {
  product: Product;
  quantity: number;
  selectedColor?: string;
}

interface CartCheckoutDrawerProps {
  open: boolean;
  items: CartItem[];
  pincodes: ServicePincode[];
  deliveryPincodes?: Array<string | ServicePincodeRule>;
  customer: Customer | null;
  appliedQrCode: string;
  onClose: () => void;
  onUpdateQty: (
    productId: string,
    delta: number,
    selectedColor?: string,
  ) => void;
  onRemoveItem: (productId: string, selectedColor?: string) => void;
  onOrderPlaced: (order: Order, updatedCustomer?: Customer) => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  open,
  items,
  pincodes,
  deliveryPincodes,
  customer,
  appliedQrCode,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onOrderPlaced,
}) => {
  const [customerName, setCustomerName] = useState(customer?.name || '');
  const [mobile, setMobile] = useState(customer?.mobile || '');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState(() => {
    try {
      const saved = normalizePincode(localStorage.getItem('rme_checked_pincode'));
      return /^\d{6}$/.test(saved) ? saved : '484774';
    } catch {
      return '484774';
    }
  });
  const [pincodeStatus, setPincodeStatus] = useState<{
    checked: boolean;
    available: boolean;
    message?: string;
    servicePin?: ServicePincode;
  }>({ checked: false, available: false });

  const [qrInput, setQrInput] = useState(appliedQrCode || customer?.qrId || '');
  const [verifiedQrCustomer, setVerifiedQrCustomer] =
    useState<Customer | null>(customer);
  const [qrError, setQrError] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [redeemWallet, setRedeemWallet] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');

  useEffect(() => {
    if (customer) {
      setCustomerName((prev) => prev || customer.name);
      setMobile((prev) => prev || customer.mobile);
      setAddress((prev) => prev || customer.address || '');
      if (!qrInput) {
        setQrInput(customer.qrId);
        setVerifiedQrCustomer(customer);
      }
    }
  }, [customer]);

  useEffect(() => {
    if (appliedQrCode) {
      setQrInput(appliedQrCode);
      void verifyQrCode(appliedQrCode);
    }
  }, [appliedQrCode]);

  useEffect(() => {
    if (!open) return;
    const cleanPin = normalizePincode(pincode);
    if (/^\d{6}$/.test(cleanPin)) {
      void checkPincode(cleanPin);
    } else {
      setPincodeStatus({ checked: false, available: false });
    }
  }, [pincode, open, pincodes, deliveryPincodes]);

  const checkPincode = async (rawPin: string) => {
    const cleanPin = normalizePincode(rawPin);
    const localMatch = findServiceablePincode(
      cleanPin,
      pincodes,
      deliveryPincodes,
    );
    if (localMatch) {
      setPincodeStatus({
        checked: true,
        available: true,
        message: formatDeliveryAvailableMessage(localMatch),
        servicePin: localMatch,
      });
    }

    try {
      const res = await fetch(
        `/api/pincodes/check?pincode=${encodeURIComponent(cleanPin)}`,
      );
      if (!res.ok) {
        if (!localMatch) {
          setPincodeStatus({
            checked: true,
            available: false,
            message: 'Could not verify pincode right now.',
          });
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
        setPincodeStatus({
          checked: true,
          available: true,
          message:
            typeof data.message === 'string' && data.message.trim()
              ? data.message
              : formatDeliveryAvailableMessage(normalizedPinObj),
          servicePin: normalizedPinObj,
        });
      } else {
        setPincodeStatus({
          checked: true,
          available: false,
          message:
            data.message ||
            'Abhi delivery sirf local area (Jaisinghnagar / Beohari / Bansagar - 484774, 484665, 484771) me uplabdh hai.',
          servicePin: undefined,
        });
      }
    } catch {
      if (!localMatch) {
        setPincodeStatus({
          checked: true,
          available: false,
          message: 'Could not verify pincode right now.',
        });
      }
    }
  };

  const verifyQrCode = async (code: string) => {
    const cleaned = code.trim().toUpperCase();
    setQrError('');
    if (!cleaned) {
      setVerifiedQrCustomer(null);
      return;
    }
    try {
      const res = await fetch(
        `/api/customers/by-qr/${encodeURIComponent(cleaned)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setVerifiedQrCustomer(null);
        setQrError(data.error || 'QR ID not found.');
        return;
      }
      setVerifiedQrCustomer(data.customer);
    } catch {
      setQrError('Network error verifying QR ID.');
    }
  };

  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );
  const qrDiscountAmount = verifiedQrCustomer
    ? items.reduce((sum, item) => {
        const pct = Math.min(
          25,
          Math.max(
            5,
            verifiedQrCustomer.tierPercent || 5,
            item.product.qrDiscountPercent,
          ),
        );
        return sum + Math.round((item.product.price * item.quantity * pct) / 100);
      }, 0)
    : 0;

  const pointsDiscount =
    verifiedQrCustomer && redeemPoints && verifiedQrCustomer.points > 0
      ? Math.min(
          verifiedQrCustomer.points,
          Math.max(0, subtotal - qrDiscountAmount - 1),
        )
      : 0;

  const walletDiscount =
    verifiedQrCustomer &&
    redeemWallet &&
    (verifiedQrCustomer.walletBalance || 0) > 0
      ? Math.min(
          verifiedQrCustomer.walletBalance || 0,
          Math.max(0, subtotal - qrDiscountAmount - pointsDiscount - 1),
        )
      : 0;

  const deliveryCharge = pincodeStatus.available
    ? pincodeStatus.servicePin?.deliveryCharge ?? 0
    : 0;

  const totalAmount = Math.max(
    0,
    subtotal -
      qrDiscountAmount -
      pointsDiscount -
      walletDiscount +
      deliveryCharge,
  );

  const upiUri = `upi://pay?pa=7999697974@ybl&pn=${encodeURIComponent(
    'Ravi Mobile and Electronic',
  )}&am=${totalAmount}&cu=INR`;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');
    if (!pincodeStatus.available) {
      setOrderError(
        pincodeStatus.message ||
          'Abhi delivery sirf local area (Pondi Kala / Beohari) me uplabdh hai.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          mobile,
          address,
          pincode: normalizePincode(pincode),
          qrCodeUsed: verifiedQrCustomer?.qrId || '',
          redeemPoints,
          redeemWallet,
          paymentMethod,
          items: items.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
            ...(i.selectedColor ? { selectedColor: i.selectedColor } : {}),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrderError(data.error || 'Failed to place order.');
        return;
      }
      onOrderPlaced(data.order, data.customer);
    } catch {
      setOrderError('Network error while placing order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart and Checkout"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-950 h-full flex flex-col border-l border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-rose-600" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Cart &amp; Checkout ({items.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Cart"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ShoppingBag className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="font-semibold text-slate-900 dark:text-white">
                Your cart is empty
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add mobiles, accessories, fashion, or solar items to checkout.
              </p>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleCheckout} className="space-y-6">
              <div className="space-y-3">
                {items.map(({ product, quantity, selectedColor }) => (
                  <div
                    key={`${product.id}-${selectedColor || 'default'}`}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    <ProductVisual
                      imageUrl={getProductImages(product)[0]}
                      title={product.title}
                      fit="contain"
                      className="w-16 h-16 rounded-xl shrink-0 border border-slate-200 dark:border-slate-800"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white line-clamp-1">
                        {product.title}
                      </div>
                      {selectedColor && (
                        <div className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                          Color: {selectedColor}
                        </div>
                      )}
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        ₹{product.price.toLocaleString('en-IN')} ·{' '}
                        <span className="text-amber-600 dark:text-amber-400">
                          {product.qrDiscountPercent}% base QR off
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(product.id, -1, selectedColor)
                          }
                          aria-label="Decrease quantity"
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-xs font-mono font-bold tabular-nums px-1">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(product.id, 1, selectedColor)
                          }
                          aria-label="Increase quantity"
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(product.id, selectedColor)}
                      aria-label="Remove item"
                      className="p-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-amber-500" />
                    <span>Apply Loyalty QR Card (5%–25% Tier Profit)</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value.toUpperCase())}
                    placeholder="Enter QR ID (e.g. RME-1001)"
                    className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => void verifyQrCode(qrInput)}
                    className="h-10 px-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>
                {qrError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {qrError}
                  </p>
                )}
                {verifiedQrCustomer && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {verifiedQrCustomer.qrId} verified ({verifiedQrCustomer.name} ·{' '}
                        {verifiedQrCustomer.tierPercent}% Tier)
                      </span>
                    </div>
                    {(verifiedQrCustomer.walletBalance || 0) > 0 && (
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={redeemWallet}
                          onChange={(e) => setRedeemWallet(e.target.checked)}
                          className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                        <span>
                          Use ₹{(verifiedQrCustomer.walletBalance || 0).toLocaleString('en-IN')} Wallet Balance
                        </span>
                      </label>
                    )}
                    {verifiedQrCustomer.points > 0 && (
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={redeemPoints}
                          onChange={(e) => setRedeemPoints(e.target.checked)}
                          className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                        />
                        <span>
                          Redeem {verifiedQrCustomer.points} Loyalty Points (₹
                          {verifiedQrCustomer.points} off)
                        </span>
                      </label>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Delivery Address &amp; Pincode Check
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={mobile}
                    onChange={(e) =>
                      setMobile(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="10-Digit Mobile"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={pincode}
                    onChange={(e) =>
                      setPincode(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="6-Digit Pincode (e.g. 484774)"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  />
                  {pincodeStatus.checked && (
                    <div
                      className={`mt-1.5 rounded-xl px-3 py-2.5 text-xs ${
                        pincodeStatus.available
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {pincodeStatus.available && pincodeStatus.servicePin ? (
                        <div className="space-y-1">
                          <div className="flex items-start gap-1.5 font-bold">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                            <span>
                              Delivery Available at PIN{' '}
                              {normalizePincode(pincodeStatus.servicePin.pincode)}
                              {pincodeStatus.servicePin.villageName &&
                              pincodeStatus.servicePin.villageName !==
                                'Local Service Area'
                                ? ` (${pincodeStatus.servicePin.villageName})`
                                : ''}
                            </span>
                          </div>
                          <div className="pl-5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold">
                            <span className="text-emerald-700 dark:text-emerald-300">
                              {pincodeStatus.servicePin.deliveryCharge === 0
                                ? 'FREE Delivery'
                                : `Delivery Charge: ₹${pincodeStatus.servicePin.deliveryCharge}`}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              Est. Time:{' '}
                              {pincodeStatus.servicePin.estimatedDeliveryTime ||
                                DEFAULT_ESTIMATED_DELIVERY_TIME}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-1.5 font-semibold">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                          <span>
                            {pincodeStatus.message ||
                              'Abhi delivery sirf local area (Jaisinghnagar / Beohari / Bansagar - 484774, 484665, 484771) me uplabdh hai.'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House / Ward / Village Landmark (e.g. Near SBI Kiosk, Main Road, Pondi Kala)"
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Payment Method
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COD')}
                    className={`h-11 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                      paymentMethod === 'COD'
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Cash on Delivery (COD)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('UPI')}
                    className={`h-11 rounded-xl border text-xs sm:text-sm font-semibold transition-colors ${
                      paymentMethod === 'UPI'
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    UPI QR Payment
                  </button>
                </div>

                {paymentMethod === 'UPI' && (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-4">
                    <QrCodeCanvas
                      value={upiUri}
                      size={104}
                      label="UPI Payment QR Code"
                    />
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Scan with any UPI App
                      </div>
                      <p className="font-mono text-[11px]">
                        Payable: ₹{totalAmount.toLocaleString('en-IN')}
                      </p>
                      <p>
                        PhonePe / GPay / Paytm supported. Tap Place Order after
                        completing payment.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs sm:text-sm tabular-nums">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                {qrDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>QR Card Profit Discount</span>
                    <span>-₹{qrDiscountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {pointsDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Points Redeemed</span>
                    <span>-₹{pointsDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                {walletDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Wallet Balance Used</span>
                    <span>-₹{walletDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Delivery Charge</span>
                  <span>
                    {deliveryCharge === 0 ? 'Free' : `₹${deliveryCharge}`}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-base font-extrabold text-slate-900 dark:text-white">
                  <span>Total Payable</span>
                  <span>₹{totalAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {orderError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {orderError}
                </div>
              )}
            </form>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || !pincodeStatus.available}
              className="w-full min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center transition-colors"
            >
              {submitting
                ? 'Placing Order...'
                : `Place Order · ₹${totalAmount.toLocaleString('en-IN')}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
