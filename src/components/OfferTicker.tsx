import React from 'react';

interface OfferTickerProps {
  text: string;
  enabled: boolean;
  scheduleStart?: string;
  scheduleEnd?: string;
}

export const OfferTicker: React.FC<OfferTickerProps> = ({
  text,
  enabled,
  scheduleStart,
  scheduleEnd,
}) => {
  if (!enabled || !text.trim()) return null;

  const now = Date.now();
  if (scheduleStart) {
    const startMs = new Date(scheduleStart).getTime();
    if (!Number.isNaN(startMs) && now < startMs) return null;
  }
  if (scheduleEnd) {
    const endMs = new Date(scheduleEnd).getTime();
    if (!Number.isNaN(endMs) && now > endMs) return null;
  }

  return (
    <div
      aria-label="Store Offer Announcements"
      className="bg-gradient-to-r from-rose-600 via-blue-700 to-rose-600 text-white border-b border-black/10 dark:border-white/10 overflow-hidden h-8 flex items-center"
    >
      <div className="animate-rme-marquee flex items-center text-xs font-semibold tracking-wide whitespace-nowrap">
        <span className="px-6">{text}</span>
        <span className="px-6" aria-hidden="true">
          {text}
        </span>
        <span className="px-6" aria-hidden="true">
          {text}
        </span>
      </div>
    </div>
  );
};
