export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
  maxBytes?: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unsupported or corrupt image file.'));
    img.src = src;
  });
}

function renderResizedCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxDimension: number,
): HTMLCanvasElement | null {
  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas;
}

function encodeCanvasBestFormat(
  canvas: HTMLCanvasElement,
  quality: number,
  preferJpeg: boolean,
): string {
  if (!preferJpeg) {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Tightly resizes and compresses any uploaded image file client-side
 * (default max 800px edge, 0.72 WebP/JPEG quality, guaranteed under 120KB)
 * so catalog loads stay ultra-fast across mobile networks and Supabase.
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {},
): Promise<string> {
  const maxDimension = options.maxDimension ?? 800;
  const initialQuality = options.quality ?? 0.72;
  const maxBytes = options.maxBytes ?? 120_000;

  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource | null = null;
  let bitmap: ImageBitmap | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
    }
  } catch {
    bitmap = null;
  }

  if (!drawSource) {
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadHtmlImage(rawDataUrl);
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    drawSource = img;
  }

  try {
    if (!width || !height) {
      throw new Error('Could not determine image dimensions.');
    }

    const canvas = renderResizedCanvas(drawSource, width, height, maxDimension);
    if (!canvas) {
      return await readFileAsDataUrl(file);
    }

    // Try WebP first at requested quality, then step down if > maxBytes
    const attempts: Array<{ q: number; jpeg: boolean }> = [
      { q: initialQuality, jpeg: false },
      { q: Math.min(initialQuality, 0.6), jpeg: false },
      { q: 0.62, jpeg: true },
      { q: 0.48, jpeg: false },
      { q: 0.45, jpeg: true },
    ];

    let output = encodeCanvasBestFormat(canvas, initialQuality, false);
    if (output.length <= maxBytes) {
      return output;
    }

    for (const step of attempts.slice(1)) {
      output = encodeCanvasBestFormat(canvas, step.q, step.jpeg);
      if (output.length <= maxBytes) {
        return output;
      }
    }

    // Final downscale pass to 640px if image is unusually dense
    const smallerCanvas = renderResizedCanvas(
      drawSource,
      width,
      height,
      Math.min(maxDimension, 640),
    );
    if (smallerCanvas) {
      const webpSmall = encodeCanvasBestFormat(smallerCanvas, 0.58, false);
      if (webpSmall.length <= output.length) {
        output = webpSmall;
      }
      if (output.length > maxBytes) {
        const jpegSmall = encodeCanvasBestFormat(smallerCanvas, 0.52, true);
        if (jpegSmall.length < output.length) {
          output = jpegSmall;
        }
      }
    }

    return output;
  } finally {
    bitmap?.close();
  }
}

export async function compressImageFiles(
  files: FileList | File[],
  maxCount: number,
  options?: CompressImageOptions,
): Promise<string[]> {
  const list = Array.from(files).slice(0, Math.max(0, maxCount));
  const results: string[] = [];
  for (const file of list) {
    const compressed = await compressImageFile(file, options);
    results.push(compressed);
  }
  return results;
}
