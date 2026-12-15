function hashLogoString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

async function renderSquareIconPngDataUrl(
  src: string,
  size: number,
): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);

        const iw = img.naturalWidth || img.width || size;
        const ih = img.naturalHeight || img.height || size;
        const scale = Math.max(size / iw, size / ih);
        const drawW = iw * scale;
        const drawH = ih * scale;
        const dx = (size - drawW) / 2;
        const dy = (size - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);

        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function updateLinkTag(
  id: string,
  rel: string,
  href: string,
  extra?: { type?: string; sizes?: string },
) {
  let el = document.getElementById(id) as HTMLLinkElement | null;
  if (!el) {
    el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  }
  if (!el) {
    el = document.createElement('link');
    el.id = id;
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
  if (extra?.type) el.type = extra.type;
  if (extra?.sizes) el.sizes = extra.sizes;
}

export async function syncPwaAppIcons(logoUrl?: string): Promise<void> {
  if (typeof document === 'undefined') return;
  const trimmed = (logoUrl || '').trim();
  const version = trimmed ? hashLogoString(trimmed) : 'default';

  updateLinkTag('pwa-manifest-link', 'manifest', `/api/manifest.json?v=${version}`);

  if (!trimmed) {
    updateLinkTag('pwa-apple-icon', 'apple-touch-icon', '/apple-touch-icon.png', {
      sizes: '180x180',
    });
    updateLinkTag('pwa-favicon', 'icon', '/pwa-192x192.png', {
      type: 'image/png',
      sizes: '192x192',
    });
    return;
  }

  const [applePng, faviconPng] = await Promise.all([
    renderSquareIconPngDataUrl(trimmed, 180),
    renderSquareIconPngDataUrl(trimmed, 192),
  ]);

  updateLinkTag(
    'pwa-apple-icon',
    'apple-touch-icon',
    applePng || `/api/pwa-icon?size=180&v=${version}`,
    { sizes: '180x180' },
  );

  updateLinkTag(
    'pwa-favicon',
    'icon',
    faviconPng || `/api/pwa-icon?size=192&v=${version}`,
    { type: 'image/png', sizes: '192x192' },
  );
}
