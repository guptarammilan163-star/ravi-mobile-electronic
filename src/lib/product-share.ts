import type { Product } from '../types.ts';

export const STORE_SHARE_BASE_URL = 'https://ravi-mobile-electronic.pages.dev';

export function buildProductShareUrl(productId: string): string {
  return `${STORE_SHARE_BASE_URL}/?product=${encodeURIComponent(productId)}`;
}

export function showToastMessage(message: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('rme:toast', {
      detail: { message },
    }),
  );
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.className = 'fixed -left-[9999px] top-0 opacity-0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}

export async function shareProduct(
  product: Product,
): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = buildProductShareUrl(product.id);
  const formattedPrice = `₹${product.price.toLocaleString('en-IN')}`;
  const title = `${product.title} — Ravi Mobile & Electronic`;
  const text = `${product.title} — ${formattedPrice} | Ravi Mobile & Electronic\n${url}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title,
        text: `${product.title} — ${formattedPrice} at Ravi Mobile & Electronic`,
        url,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to clipboard copy if share fails or isn't supported for this context
    }
  }

  const copied = await copyTextToClipboard(text);
  if (copied) {
    showToastMessage('Product link copied!');
    return 'copied';
  }
  return 'cancelled';
}
