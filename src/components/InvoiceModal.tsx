import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { Order, OrderItem, PaymentMethod } from '../types.ts';
import { StoreLogo } from './StoreLogo.tsx';

interface InvoiceModalProps {
  order: Order | null;
  logoUrl?: string;
  canEdit?: boolean;
  adminToken?: string | null;
  initialEditMode?: boolean;
  autoPrint?: boolean;
  onClose: () => void;
  onBillSaved?: (updatedOrder: Order) => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  order,
  logoUrl,
  canEdit = false,
  adminToken = null,
  initialEditMode = false,
  autoPrint = false,
  onClose,
  onBillSaved,
}) => {
  const [editMode, setEditMode] = useState(initialEditMode);
  const [customerName, setCustomerName] = useState('');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [items, setItems] = useState<OrderItem[]>([]);
  const [extraDiscount, setExtraDiscount] = useState('0');
  const [deliveryCharge, setDeliveryCharge] = useState('0');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!order) return;
    setEditMode(Boolean(canEdit && initialEditMode));
    setCustomerName(order.customerName);
    setAddress(order.address);
    setPaymentMethod(order.paymentMethod);
    setItems(order.items.map((it) => ({ ...it })));
    setExtraDiscount(String(order.extraDiscount ?? 0));
    setDeliveryCharge(String(order.deliveryCharge ?? 0));
    setMsg('');
    setErr('');
  }, [order, canEdit, initialEditMode]);

  const triggerPrint = () => {
    document.body.classList.add('printing-invoice');
    const cleanup = () => {
      document.body.classList.remove('printing-invoice');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 80);
  };

  useEffect(() => {
    if (order && autoPrint) {
      const timer = setTimeout(() => {
        triggerPrint();
      }, 150);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [order, autoPrint]);

  if (!order) return null;

  const computedSubtotal = items.reduce(
    (s, it) => s + Math.max(0, Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1),
    0,
  );
  const computedQrDiscount = items.reduce((s, it) => {
    const line =
      Math.max(0, Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1);
    const pct = Math.min(25, Math.max(0, Number(it.qrDiscountPercent) || 0));
    return s + Math.round((line * pct) / 100);
  }, 0);
  const pointsRedeemed = order.pointsRedeemed ?? 0;
  const parsedExtraDiscount = Math.max(0, Number(extraDiscount) || 0);
  const parsedDelivery = Math.max(0, Number(deliveryCharge) || 0);
  const computedTotal = Math.max(
    0,
    computedSubtotal -
      computedQrDiscount -
      pointsRedeemed -
      parsedExtraDiscount +
      parsedDelivery,
  );

  const handleAddBlankItem = () => {
    setItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        title: 'Store Item',
        price: 0,
        quantity: 1,
        qrDiscountPercent: 0,
        imageUrl: '',
      },
    ]);
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !adminToken) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/bill`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          customerName,
          address,
          paymentMethod,
          items,
          extraDiscount: parsedExtraDiscount,
          deliveryCharge: parsedDelivery,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || 'Could not update bill.');
        return;
      }
      setEditMode(false);
      setMsg('Bill updated and saved!');
      if (onBillSaved && data.order) {
        onBillSaved(data.order as Order);
      }
    } catch {
      setErr('Network error saving bill.');
    } finally {
      setSaving(false);
    }
  };

  const displaySubtotal = editMode ? computedSubtotal : order.subtotal;
  const displayQrDisc = editMode ? computedQrDiscount : order.qrDiscountAmount;
  const displayExtraDisc = editMode
    ? parsedExtraDiscount
    : (order.extraDiscount ?? 0);
  const displayDelivery = editMode ? parsedDelivery : order.deliveryCharge;
  const displayTotal = editMode ? computedTotal : order.totalAmount;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Retail Invoice ${order.orderNumber}`}
    >
      <div className="w-full max-w-3xl max-h-[92vh] bg-white dark:bg-slate-950 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Action Bar (hidden during print) */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900 no-print">
          <div className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            Retail / Tax Invoice ·{' '}
            <span className="font-mono text-blue-700 dark:text-blue-400">
              {order.orderNumber}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditMode((p) => !p);
                  setMsg('');
                  setErr('');
                }}
                className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
                  editMode
                    ? 'bg-amber-500 border-amber-500 text-slate-950'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{editMode ? 'Cancel Edit' : 'Edit Bill'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={triggerPrint}
              className="h-9 px-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Bill</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Invoice"
              className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Invoice Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {msg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2 no-print">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{msg}</span>
            </div>
          )}
          {err && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-300 no-print">
              {err}
            </div>
          )}

          {editMode && canEdit ? (
            <form onSubmit={handleSaveBill} className="space-y-5">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="COD">Cash / Counter COD</option>
                    <option value="UPI">UPI QR Payment</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Bill Items
                  </span>
                  <button
                    type="button"
                    onClick={handleAddBlankItem}
                    className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                {items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    <input
                      type="text"
                      required
                      value={item.title}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((p, i) =>
                            i === idx ? { ...p, title: e.target.value } : p,
                          ),
                        )
                      }
                      placeholder="Item Name"
                      className="col-span-12 sm:col-span-5 h-9 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      required
                      value={item.quantity}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((p, i) =>
                            i === idx
                              ? {
                                  ...p,
                                  quantity: Math.max(1, Number(e.target.value) || 1),
                                }
                              : p,
                          ),
                        )
                      }
                      placeholder="Qty"
                      className="col-span-4 sm:col-span-2 h-9 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      required
                      value={item.price}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((p, i) =>
                            i === idx
                              ? { ...p, price: Math.max(0, Number(e.target.value) || 0) }
                              : p,
                          ),
                        )
                      }
                      placeholder="Rate ₹"
                      className="col-span-4 sm:col-span-2 h-9 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      max={25}
                      value={item.qrDiscountPercent}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((p, i) =>
                            i === idx
                              ? {
                                  ...p,
                                  qrDiscountPercent: Math.min(
                                    25,
                                    Math.max(0, Number(e.target.value) || 0),
                                  ),
                                }
                              : p,
                          ),
                        )
                      }
                      placeholder="Disc %"
                      className="col-span-3 sm:col-span-2 h-9 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() =>
                        setItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove item"
                      className="col-span-1 h-9 rounded-lg text-rose-600 disabled:opacity-30 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Extra Store Discount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={extraDiscount}
                    onChange={(e) => setExtraDiscount(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Delivery Charge (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={deliveryCharge}
                    onChange={(e) => setDeliveryCharge(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 tabular-nums">
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Subtotal: ₹{displaySubtotal.toLocaleString('en-IN')} · QR
                  Disc: -₹{displayQrDisc.toLocaleString('en-IN')} · Extra: -₹
                  {displayExtraDisc.toLocaleString('en-IN')}
                </div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  Updated Total: ₹{displayTotal.toLocaleString('en-IN')}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Bill...' : 'Save Updated Bill'}</span>
              </button>
            </form>
          ) : (
            /* Printable Invoice Sheet */
            <div
              id="rme-printable-invoice"
              className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-6"
            >
              {/* Store Header with Circular Logo */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-slate-900">
                <div className="flex items-center gap-3.5">
                  <StoreLogo logoUrl={logoUrl} sizeClass="w-14 h-14" />
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-black tracking-tight text-slate-900">
                      RAVI MOBILE &amp; ELECTRONIC
                    </h2>
                    <div className="text-xs font-bold text-rose-700">
                      रवि मोबाइल एण्ड इलेक्ट्रॉनिक
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 max-w-sm">
                      SBI Kiosk ke paas, Main Road, Pondi Kala (Near Beohari),
                      Dist. Shahdol (M.P.)
                    </p>
                    <p className="text-[11px] font-mono font-bold text-slate-900 mt-0.5">
                      Mobile / Helpline: 7999697974
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="inline-block px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-extrabold tracking-wider uppercase">
                    Retail Invoice
                  </div>
                  <div className="font-mono text-base font-extrabold text-slate-900 mt-1.5">
                    Bill #{order.orderNumber}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Date:{' '}
                    {new Date(order.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>

              {/* Customer & Billing Meta */}
              <div className="grid sm:grid-cols-2 gap-4 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200">
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Billed To
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {order.customerName}
                  </div>
                  <div className="font-mono text-slate-700">
                    Mobile: +91 {order.mobile}
                  </div>
                  <div className="text-slate-600">
                    {order.address} · {order.villageName} ({order.pincode})
                  </div>
                </div>

                <div className="space-y-1 sm:text-right">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Payment &amp; Loyalty Details
                  </div>
                  <div className="font-semibold text-slate-900">
                    Mode:{' '}
                    {order.paymentMethod === 'COD'
                      ? 'Cash / Counter COD'
                      : 'UPI QR Payment'}
                  </div>
                  <div className="font-mono text-slate-700">
                    Loyalty QR ID: {order.qrCodeUsed || 'Walk-in Customer'}
                  </div>
                  <div className="text-slate-600">Status: {order.status}</div>
                </div>
              </div>

              {/* Itemized Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b-2 border-slate-900 text-[11px] uppercase tracking-wider text-slate-600">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-3">Item Description</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 px-2 text-right">Rate (₹)</th>
                      <th className="py-2 px-2 text-right">QR Disc</th>
                      <th className="py-2 pl-2 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 tabular-nums">
                    {order.items.map((it, idx) => {
                      const lineGross = it.price * it.quantity;
                      const lineDisc = Math.round(
                        (lineGross * (it.qrDiscountPercent || 0)) / 100,
                      );
                      const lineNet = Math.max(0, lineGross - lineDisc);
                      return (
                        <tr key={`${it.productId}-${idx}`}>
                          <td className="py-2.5 pr-2 font-mono text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">
                            {it.title}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono">
                            {it.quantity}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono">
                            ₹{it.price.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono text-emerald-700">
                            {it.qrDiscountPercent > 0
                              ? `${it.qrDiscountPercent}%`
                              : '—'}
                          </td>
                          <td className="py-2.5 pl-2 text-right font-mono font-bold text-slate-900">
                            ₹{lineNet.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Totals Summary */}
              <div className="flex justify-end">
                <div className="w-full sm:w-72 space-y-1.5 text-xs tabular-nums border-t border-slate-200 pt-3">
                  <div className="flex justify-between text-slate-600">
                    <span>Gross Subtotal</span>
                    <span className="font-mono">
                      ₹{displaySubtotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {displayQrDisc > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>QR Card Discount</span>
                      <span className="font-mono">
                        -₹{displayQrDisc.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {(order.pointsRedeemed ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Wallet / Points Redeemed</span>
                      <span className="font-mono">
                        -₹{(order.pointsRedeemed ?? 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {displayExtraDisc > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Extra Store Discount</span>
                      <span className="font-mono">
                        -₹{displayExtraDisc.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery Charge</span>
                    <span className="font-mono">
                      {displayDelivery === 0
                        ? 'FREE'
                        : `₹${displayDelivery.toLocaleString('en-IN')}`}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-base font-black text-slate-900 border-t-2 border-slate-900 pt-2 mt-1">
                    <span>Total Payable</span>
                    <span className="font-mono">
                      ₹{displayTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer Policy & Signatory */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-end justify-between gap-4 text-[11px] text-slate-600">
                <div className="max-w-md space-y-1">
                  <div className="font-bold text-slate-900">
                    Terms &amp; 2-Day Replacement Policy:
                  </div>
                  <p>
                    2-Day replacement valid only on manufacturing defects with
                    original packaging box &amp; invoice. Physical, screen, or
                    liquid damage is not covered.
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    For Ravi Mobile &amp; Electronic
                  </div>
                  <div className="mt-4 font-semibold text-slate-800">
                    Ravendra Gupta (Ravi) · Auth. Signatory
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
