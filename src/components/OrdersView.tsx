import React, { useState } from 'react';
import { Check, FileText, Package, Printer, Search, Truck } from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';
import {
  ORDER_STATUS_STEPS,
  type Customer,
  type Order,
} from '../types.ts';
import { InvoiceModal } from './InvoiceModal.tsx';

interface OrdersViewProps {
  orders: Order[];
  customer: Customer | null;
  language?: AppLanguage;
  logoUrl?: string;
  onLookupByMobile: (mobile: string) => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  customer,
  language = 'en',
  logoUrl,
  onLookupByMobile,
}) => {
  const t = getTranslations(language);
  const [lookupMobile, setLookupMobile] = useState(customer?.mobile || '');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [invoiceAutoPrint, setInvoiceAutoPrint] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupMobile.replace(/\D/g, '');
    if (cleaned.length === 10) {
      onLookupByMobile(cleaned);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-24 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t.orders.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {t.orders.subtitle}
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="tel"
              maxLength={10}
              value={lookupMobile}
              onChange={(e) =>
                setLookupMobile(e.target.value.replace(/\D/g, ''))
              }
              placeholder={t.orders.trackPlaceholder}
              className="h-10 pl-9 pr-3 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            className="h-10 px-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            {t.orders.trackBtn}
          </button>
        </form>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
            <Package className="w-6 h-6" />
          </div>
          <h2 className="font-semibold text-base text-slate-900 dark:text-white">
            {t.orders.emptyTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t.orders.emptySub}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const activeStepIndex = Math.max(
              0,
              ORDER_STATUS_STEPS.indexOf(order.status),
            );

            return (
              <article
                key={order.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(order.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                      {order.customerName} · {order.villageName} (
                      <span className="font-mono">{order.pincode}</span>)
                    </div>
                  </div>

                  <div className="text-right tabular-nums space-y-1.5">
                    <div>
                      <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                        ₹{order.totalAmount.toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {order.paymentMethod === 'COD'
                          ? 'Cash on Delivery'
                          : 'UPI QR Payment'}
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceAutoPrint(false);
                          setInvoiceOrder(order);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                        <span>{t.orders.viewBillBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceAutoPrint(true);
                          setInvoiceOrder(order);
                        }}
                        aria-label={t.orders.printBillBtn}
                        className="px-2.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="py-2">
                  <div className="grid grid-cols-4 gap-2 relative">
                    {ORDER_STATUS_STEPS.map((step, idx) => {
                      const completed = idx <= activeStepIndex;
                      const isCurrent = idx === activeStepIndex;
                      const stepLabel = t.orders.steps[step] || step;
                      return (
                        <div
                          key={step}
                          className="flex flex-col items-center text-center relative"
                        >
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                              completed
                                ? isCurrent
                                  ? 'bg-rose-600 text-white ring-4 ring-rose-600/20'
                                  : 'bg-blue-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                            }`}
                          >
                            {completed ? (
                              idx === 2 ? (
                                <Truck className="w-4 h-4" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )
                            ) : (
                              idx + 1
                            )}
                          </div>
                          <span
                            className={`mt-2 text-[11px] leading-tight font-medium ${
                              completed
                                ? 'text-slate-900 dark:text-white font-semibold'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {stepLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${item.productId}-${idx}`}
                      className="flex items-center justify-between text-xs sm:text-sm text-slate-700 dark:text-slate-300"
                    >
                      <span className="truncate pr-4">
                        {item.title}{' '}
                        <span className="text-slate-400">× {item.quantity}</span>
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                  {order.qrDiscountAmount > 0 && (
                    <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400 font-semibold pt-1">
                      <span>QR Loyalty Discount ({order.qrCodeUsed})</span>
                      <span className="font-mono tabular-nums">
                        -₹{order.qrDiscountAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <InvoiceModal
        order={invoiceOrder}
        logoUrl={logoUrl}
        canEdit={false}
        autoPrint={invoiceAutoPrint}
        onClose={() => {
          setInvoiceOrder(null);
          setInvoiceAutoPrint(false);
        }}
      />
    </div>
  );
};

