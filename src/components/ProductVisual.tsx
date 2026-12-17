import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Cable,
  Fan,
  Gamepad2,
  Glasses,
  Lightbulb,
  Smartphone,
  Speaker,
  Wind,
  Zap,
} from 'lucide-react';

interface ProductVisualProps {
  imageUrl: string;
  title: string;
  className?: string;
  fit?: 'cover' | 'contain';
  loading?: 'lazy' | 'eager';
}

function SvgIllustration({ kind, title }: { kind: string; title: string }) {
  switch (kind) {
    case 'svg:keypad-phone':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-20 h-32 rounded-xl bg-slate-900 dark:bg-slate-950 border-2 border-slate-700 p-2 flex flex-col justify-between shadow-md">
            <div className="h-10 rounded bg-blue-600/90 flex items-center justify-center">
              <Smartphone className="w-5 h-5 text-white" />
            </div>
            <div className="grid grid-cols-3 gap-1">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span
                  key={idx}
                  className="h-2.5 rounded-xs bg-slate-700 dark:bg-slate-800"
                />
              ))}
            </div>
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Dual SIM Keypad
          </span>
        </div>
      );
    case 'svg:home-theatre':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="flex items-end gap-2">
            <div className="w-8 h-20 rounded-md bg-slate-800 dark:bg-slate-950 border border-slate-700 flex flex-col items-center justify-around p-1">
              <span className="w-3 h-3 rounded-full bg-rose-600" />
              <span className="w-3 h-3 rounded-full bg-slate-600" />
            </div>
            <div className="w-20 h-24 rounded-lg bg-slate-900 dark:bg-slate-950 border border-slate-700 flex flex-col items-center justify-center shadow-md">
              <Speaker className="w-9 h-9 text-rose-500" />
            </div>
            <div className="w-8 h-20 rounded-md bg-slate-800 dark:bg-slate-950 border border-slate-700 flex flex-col items-center justify-around p-1">
              <span className="w-3 h-3 rounded-full bg-rose-600" />
              <span className="w-3 h-3 rounded-full bg-slate-600" />
            </div>
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            4.1 Surround Audio
          </span>
        </div>
      );
    case 'svg:fashion-sunglasses':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-20 h-20 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm">
            <Glasses className="w-11 h-11 text-blue-700 dark:text-blue-400" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            UV400 &amp; Leather Combo
          </span>
        </div>
      );
    case 'svg:jhatka-machine':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-rose-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-24 h-20 rounded-xl bg-slate-900 dark:bg-slate-950 border border-rose-600/50 flex items-center justify-center gap-2 shadow-sm">
            <Zap className="w-8 h-8 text-amber-400" />
            <BatteryCharging className="w-7 h-7 text-rose-500" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            12V Solar Fence Guard
          </span>
        </div>
      );
    case 'svg:led-bulb':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-20 h-20 rounded-full bg-amber-400/20 border border-amber-500/40 flex items-center justify-center">
            <Lightbulb className="w-10 h-10 text-amber-500" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            AC/DC Inverter Backup
          </span>
        </div>
      );
    case 'svg:fan':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-sky-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-20 h-20 rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
            <Fan className="w-10 h-10 text-blue-700 dark:text-sky-400" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Copper Motor Fan (पंखा)
          </span>
        </div>
      );
    case 'svg:cooler':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-cyan-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-20 h-20 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
            <Wind className="w-10 h-10 text-cyan-700 dark:text-cyan-400" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            55L Honeycomb Cooler
          </span>
        </div>
      );
    case 'svg:wires':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-red-50 to-amber-50 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-20 h-20 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center">
            <Cable className="w-10 h-10 text-red-600 dark:text-red-400" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            ISI Copper Wire (बिजली तार)
          </span>
        </div>
      );
    case 'svg:kids-toy':
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 via-rose-50 to-sky-50 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <div className="w-20 h-20 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
            <Gamepad2 className="w-10 h-10 text-rose-600 dark:text-rose-400" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Kids &amp; Toys Collection
          </span>
        </div>
      );
    default:
      return (
        <div
          role="img"
          aria-label={title}
          className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 p-4"
        >
          <Smartphone className="w-10 h-10 text-blue-700 dark:text-blue-400" />
          <span className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center line-clamp-1 px-2">
            {title}
          </span>
        </div>
      );
  }
}

export const ProductVisual: React.FC<ProductVisualProps> = ({
  imageUrl,
  title,
  className = '',
  fit = 'cover',
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  if (!imageUrl || imageUrl.startsWith('svg:') || failed) {
    return (
      <div className={`overflow-hidden ${className}`}>
        <SvgIllustration kind={imageUrl} title={title} />
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden ${
        fit === 'contain'
          ? 'bg-white dark:bg-slate-950 flex items-center justify-center'
          : 'bg-slate-100 dark:bg-slate-800'
      } ${className}`}
    >
      <img
        src={imageUrl}
        alt={title}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full transition-transform duration-300 ${
          fit === 'contain'
            ? 'object-contain p-1.5'
            : 'object-cover group-hover:scale-[1.03]'
        }`}
      />
    </div>
  );
};
