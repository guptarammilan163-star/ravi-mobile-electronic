import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CheckCircle2, QrCode, Search, VideoOff } from 'lucide-react';
import type { Customer, Product } from '../types.ts';

interface QrScannerViewProps {
  products: Product[];
  onApplyCustomerQr: (customer: Customer) => void;
  onOpenProduct: (product: Product) => void;
}

export const QrScannerView: React.FC<QrScannerViewProps> = ({
  products,
  onApplyCustomerQr,
  onOpenProduct,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [scannedCustomer, setScannedCustomer] = useState<Customer | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const processQrValue = async (rawValue: string) => {
    const cleaned = rawValue.trim();
    setErrorMessage('');
    setStatusMessage('');

    if (cleaned.toUpperCase().startsWith('PROD:')) {
      const prodId = cleaned.slice(5).trim();
      const found = products.find((p) => p.id === prodId);
      if (found) {
        setStatusMessage(`Matched Product: ${found.title}`);
        onOpenProduct(found);
      } else {
        setErrorMessage('Product QR not found in catalog.');
      }
      return;
    }

    try {
      const res = await fetch(
        `/api/customers/by-qr/${encodeURIComponent(cleaned)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || `No customer found for "${cleaned}".`);
        setScannedCustomer(null);
        return;
      }
      setScannedCustomer(data.customer);
      setStatusMessage(
        `Verified Loyalty Card ${data.customer.qrId} (${data.customer.name})`,
      );
      setCameraActive(false);
    } catch {
      setErrorMessage('Could not verify QR code right now.');
    }
  };

  useEffect(() => {
    if (!cameraActive) return;

    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const startCamera = async () => {
      try {
        setCameraError('');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const scanFrame = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (
            video &&
            canvas &&
            video.readyState === video.HAVE_ENOUGH_DATA
          ) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(
                0,
                0,
                canvas.width,
                canvas.height,
              );
              const code = jsQR(
                imageData.data,
                imageData.width,
                imageData.height,
                { inversionAttempts: 'dontInvert' },
              );
              if (code && code.data) {
                void processQrValue(code.data);
                return;
              }
            }
          }
          rafId = requestAnimationFrame(scanFrame);
        };
        rafId = requestAnimationFrame(scanFrame);
      } catch {
        setCameraError(
          'Camera access unavailable or denied. Enter QR ID manually below.',
        );
        setCameraActive(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraActive]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    void processQrValue(manualInput);
  };

  return (
    <div className="max-w-xl mx-auto px-4 pt-6 pb-24 space-y-6">
      <div className="text-center space-y-1">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          QR Scanner
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Scan a Customer Loyalty Card (RME-1001) or Product QR tag
        </p>
      </div>

      <div className="rounded-3xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800 relative aspect-[4/3] flex flex-col items-center justify-center">
        {cameraActive ? (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-52 h-52 rounded-2xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]" />
            </div>
            <button
              type="button"
              onClick={() => setCameraActive(false)}
              className="absolute bottom-4 px-4 py-2 rounded-xl bg-slate-950/80 text-white text-xs font-semibold border border-white/20"
            >
              Stop Camera
            </button>
          </>
        ) : (
          <div className="p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-white/10 text-amber-400 mx-auto flex items-center justify-center">
              {cameraError ? (
                <VideoOff className="w-8 h-8" />
              ) : (
                <Camera className="w-8 h-8" />
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xs mx-auto">
              {cameraError ||
                'Point your camera at any RME Loyalty QR Card or Product QR tag.'}
            </p>
            <button
              type="button"
              onClick={() => setCameraActive(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>Start Camera Scanner</span>
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={handleManualSubmit}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
      >
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Or enter QR ID / Mobile / Product Code
        </label>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <QrCode className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="e.g., RME-1001"
              className="w-full h-11 pl-10 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>Verify</span>
          </button>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Quick demo scan:</span>
          <button
            type="button"
            onClick={() => {
              setManualInput('RME-1001');
              void processQrValue('RME-1001');
            }}
            className="font-mono font-semibold text-blue-700 dark:text-blue-400 hover:underline"
          >
            RME-1001
          </button>
        </div>
      </form>

      {errorMessage && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-4 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          {errorMessage}
        </div>
      )}

      {statusMessage && scannedCustomer && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <div className="font-semibold text-sm text-slate-900 dark:text-white">
                  {scannedCustomer.name}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {scannedCustomer.qrId} · {scannedCustomer.points} pts
                </div>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
              {scannedCustomer.tierPercent}% Tier Profit
            </span>
          </div>

          <button
            type="button"
            onClick={() => onApplyCustomerQr(scannedCustomer)}
            className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold"
          >
            Apply {scannedCustomer.qrId} Discount to Checkout
          </button>
        </div>
      )}
    </div>
  );
};
