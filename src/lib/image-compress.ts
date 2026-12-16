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
 * Automatically resizes and compresses any uploaded image file client-side
 * (up to maxDimension on the longest edge, ~80% WebP/JPEG quality) so large
 * phone camera photos upload fast and store cleanly without cropping.
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {},
): Promise<string> {
  const maxDimension = options.maxDimension ?? 1000;
  const initialQuality = options.quality ?? 0.8;
  const maxBytes = options.maxBytes ?? 420_000;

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

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return await readFileAsDataUrl(file);
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    let output = encodeCanvasBestFormat(canvas, initialQuality, false);
    if (output.length > maxBytes) {
      output = encodeCanvasBestFormat(canvas, 0.72, true);
    }
    if (output.length > maxBytes) {
      output = encodeCanvasBestFormat(canvas, 0.62, true);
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
