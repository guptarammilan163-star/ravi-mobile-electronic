import React, { useRef, useState } from 'react';
import {
  Clock,
  Film,
  Maximize2,
  MessageCircle,
  Pause,
  Phone,
  Play,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_REPAIR_BANNER_SETTINGS,
  DEFAULT_REPAIR_PARTS,
  type RepairBannerSettings,
  type RepairPartKey,
} from '../types.ts';

interface RepairBannerSectionProps {
  title: string;
  subtitle: string;
  repairBanner?: RepairBannerSettings;
}

interface PartVisualStyle {
  imageUrl: string;
  borderClass: string;
  accentTextClass: string;
  badgeBgClass: string;
}

const PART_STYLES: Record<RepairPartKey, PartVisualStyle> = {
  display: {
    imageUrl: '/src/assets/images/repair_display_combo_stacked_1797191404927.jpg',
    borderClass: 'border-[#FACC15]/70 hover:border-[#FACC15]',
    accentTextClass: 'text-[#FACC15]',
    badgeBgClass: 'bg-[#FACC15]/15 text-[#FEF08A] border-[#FACC15]/40',
  },
  charging: {
    imageUrl: '/src/assets/images/repair_charging_pin_1797191137940.jpg',
    borderClass: 'border-[#F97316]/70 hover:border-[#F97316]',
    accentTextClass: 'text-orange-300',
    badgeBgClass: 'bg-[#F97316]/20 text-orange-200 border-[#F97316]/45',
  },
  battery: {
    imageUrl: '/src/assets/images/repair_battery_pack_1797191137007.jpg',
    borderClass: 'border-[#10B981]/75 hover:border-[#10B981]',
    accentTextClass: 'text-emerald-300',
    badgeBgClass: 'bg-[#10B981]/20 text-emerald-200 border-[#10B981]/45',
  },
  ic: {
    imageUrl: '/src/assets/images/repair_ic_board_1797191137384.jpg',
    borderClass: 'border-rose-400/70 hover:border-rose-300',
    accentTextClass: 'text-rose-200',
    badgeBgClass: 'bg-rose-500/20 text-rose-100 border-rose-400/45',
  },
  audio: {
    imageUrl: '/src/assets/images/repair_speaker_mic_1797191139542.jpg',
    borderClass: 'border-amber-300/70 hover:border-amber-200',
    accentTextClass: 'text-amber-200',
    badgeBgClass: 'bg-amber-400/20 text-amber-100 border-amber-300/45',
  },
};

const HardwareSvgFallback: React.FC<{ partKey: RepairPartKey }> = ({ partKey }) => {
  switch (partKey) {
    case 'display':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full p-2.5" aria-hidden="true">
          <path d="M24 88 L24 102 L34 102 L34 88" fill="#D97706" />
          <rect x="12" y="14" width="44" height="76" rx="5" fill="#0F172A" stroke="#94A3B8" strokeWidth="1.5" />
          <path d="M38 92 L38 106 L48 106 L48 92" fill="#EA580C" />
          <rect x="24" y="12" width="46" height="80" rx="5" fill="#1E293B" stroke="#CBD5E1" strokeWidth="1.5" />
          <path d="M52 94 L52 108 L62 108 L62 94" fill="#F59E0B" />
          <rect x="38" y="10" width="46" height="82" rx="5" fill="#1E1B4B" stroke="#FACC15" strokeWidth="1.8" />
          <path d="M68 94 L68 110 L82 110 L82 94" fill="#F97316" stroke="#FDBA74" strokeWidth="1" />
          <rect x="52" y="8" width="52" height="86" rx="6" fill="#09090B" stroke="#FACC15" strokeWidth="2.2" />
          <rect x="56" y="13" width="44" height="74" rx="3" fill="#1E293B" />
          <rect x="58" y="31" width="40" height="14" rx="2.5" fill="#DC2626" stroke="#FACC15" strokeWidth="1" />
          <text x="78" y="40.5" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="900">MEETO</text>
          <rect x="58" y="48" width="40" height="13" rx="2.5" fill="#FACC15" stroke="#DC2626" strokeWidth="1" />
          <text x="78" y="57" textAnchor="middle" fill="#0F172A" fontSize="6.5" fontWeight="900">BHAJWAD</text>
        </svg>
      );
    case 'charging':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full p-4" aria-hidden="true">
          <rect x="26" y="42" width="68" height="36" rx="10" fill="#27272A" stroke="#F97316" strokeWidth="3" />
          <rect x="36" y="52" width="48" height="16" rx="6" fill="#09090B" stroke="#FACC15" strokeWidth="2" />
          <line x1="42" y1="60" x2="78" y2="60" stroke="#FACC15" strokeWidth="3" strokeDasharray="3 4" />
          <path d="M40 78 L40 94 M53 78 L53 94 M67 78 L67 94 M80 78 L80 94" stroke="#FDBA74" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'battery':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full p-4" aria-hidden="true">
          <rect x="46" y="16" width="28" height="8" rx="2" fill="#10B981" />
          <rect x="30" y="24" width="60" height="80" rx="8" fill="#064E3B" stroke="#10B981" strokeWidth="3" />
          <path d="M64 40 L48 64 H60 L54 88 L74 60 H61 Z" fill="#FACC15" />
        </svg>
      );
    case 'ic':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full p-4" aria-hidden="true">
          <rect x="34" y="34" width="52" height="52" rx="6" fill="#1F2937" stroke="#FB7185" strokeWidth="3" />
          <rect x="46" y="46" width="28" height="28" rx="3" fill="#4C0519" stroke="#FACC15" strokeWidth="2" />
          <path
            d="M44 20 V34 M60 20 V34 M76 20 V34 M44 86 V100 M60 86 V100 M76 86 V100 M20 44 H34 M20 60 H34 M20 76 H34 M86 44 H100 M86 60 H100 M86 76 H100"
            stroke="#FACC15"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'audio':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full p-4" aria-hidden="true">
          <circle cx="52" cy="60" r="28" fill="#1E1B4B" stroke="#FBBF24" strokeWidth="3" />
          <circle cx="52" cy="60" r="14" fill="#F97316" fillOpacity="0.3" stroke="#FACC15" strokeWidth="2.5" />
          <circle cx="52" cy="60" r="5" fill="#FACC15" />
          <path d="M88 44 Q98 60 88 76 M96 36 Q110 60 96 84" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
  }
};

export const RepairBannerSection: React.FC<RepairBannerSectionProps> = ({
  title,
  subtitle,
  repairBanner,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const inlineVideoRef = useRef<HTMLVideoElement | null>(null);

  const config: RepairBannerSettings = {
    ...DEFAULT_REPAIR_BANNER_SETTINGS,
    ...(repairBanner ?? {}),
    parts:
      repairBanner?.parts && repairBanner.parts.length > 0
        ? repairBanner.parts
        : DEFAULT_REPAIR_PARTS,
  };

  if (config.enabled === false) {
    return null;
  }

  const displayTitle = config.title.trim() || title;
  const displaySubtitle = config.subtitle.trim() || subtitle;
  const displayBadge =
    config.badgeText.trim() || DEFAULT_REPAIR_BANNER_SETTINGS.badgeText;
  const phone = config.whatsappPhone.replace(/\D/g, '').slice(-10) || '7999697974';
  const enabledParts = config.parts.filter((p) => p.enabled !== false);
  const showVideoSlab = config.videoEnabled !== false;

  const buildPartWhatsAppUrl = (partLabel?: string) => {
    const text = partLabel
      ? `Namaste Ravi Mobile & Electronic! Mujhe ${partLabel} repairing ka rate aur time janna hai.`
      : 'Namaste Ravi Mobile & Electronic! Mujhe Mobile Repairing service book karni hai.';
    return `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
  };

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const vid = inlineVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    if (inlineVideoRef.current) {
      inlineVideoRef.current.muted = nextMuted;
    }
    setIsMuted(nextMuted);
  };

  return (
    <section
      aria-labelledby="repair-heading"
      className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#4C0519] via-[#7C2D12] to-[#3B0764] text-white p-4 sm:p-7 shadow-xl border border-[#FACC15]/40"
    >
      {/* Ambient Sunset Orange & Emerald Glow Accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#F97316]/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-[#10B981]/20 blur-3xl"
      />

      <div className="relative z-10 space-y-5">
        {/* Top Glowing Gold Banner Badge + Header + CTAs */}
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FACC15] via-amber-300 to-[#F97316] text-slate-950 text-[11px] sm:text-xs font-black tracking-wide shadow-[0_0_24px_rgba(250,204,21,0.45)] border border-yellow-200/80">
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>{displayBadge}</span>
            </div>

            <h2
              id="repair-heading"
              className="font-display text-xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-tight [text-wrap:balance]"
            >
              {displayTitle}
            </h2>

            <p className="text-xs sm:text-sm text-amber-50/90 leading-relaxed">
              {displaySubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] sm:text-xs font-semibold text-emerald-200">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#10B981]/20 border border-[#10B981]/45">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Original Parts &amp; Warranty</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/20 text-[#FEF08A]">
                <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>Same-Day Counter Repair · Pondi Kala</span>
              </span>
            </div>
          </div>

          {/* High-Contrast Action Buttons */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <a
              href={buildPartWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] via-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-600 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all shadow-[0_6px_22px_rgba(16,185,129,0.45)] border border-emerald-300/50 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>📲 रिपेयरिंग बुक करें / रेट पूछें - {phone}</span>
            </a>

            <a
              href={`tel:${phone}`}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-slate-950 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 transition-colors shadow-[0_6px_20px_rgba(250,204,21,0.35)] border border-yellow-200 whitespace-nowrap"
            >
              <Phone className="w-4 h-4 shrink-0" />
              <span className="font-mono tabular-nums">Call {phone}</span>
            </a>
          </div>
        </div>

        {/* 6-Slab Grid: 5 Repair Hardware Cards + 6th 9:16 Vertical Video Showcase */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          {enabledParts.map((part) => {
            const style = PART_STYLES[part.key];
            const isBroken = Boolean(failedImages[part.key]);
            return (
              <a
                key={part.key}
                href={buildPartWhatsAppUrl(`${part.hindiTitle} (${part.englishTitle})`)}
                target="_blank"
                rel="noopener noreferrer"
                className={`group rounded-2xl bg-slate-950/45 backdrop-blur-md border-2 ${style.borderClass} overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 shadow-lg`}
              >
                <div className="relative aspect-square w-full bg-slate-900/90 overflow-hidden">
                  {!isBroken ? (
                    <img
                      src={style.imageUrl}
                      alt={`${part.hindiTitle} — ${part.englishTitle}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [part.key]: true,
                        }))
                      }
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#4C0519] to-slate-950">
                      <HardwareSvgFallback partKey={part.key} />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/90 to-transparent pointer-events-none" />
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981] text-slate-950 text-[10px] font-extrabold tracking-tight shadow-sm whitespace-nowrap">
                    <Clock className="w-2.5 h-2.5" />
                    <span>{part.serviceTag}</span>
                  </span>
                </div>

                <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5 bg-white/5">
                  <div>
                    <div
                      className={`text-xs sm:text-sm font-extrabold leading-snug ${style.accentTextClass}`}
                    >
                      {part.hindiTitle}
                    </div>
                    <div className="text-[11px] font-bold text-white leading-tight mt-0.5">
                      {part.englishTitle}
                    </div>
                  </div>

                  <div
                    className={`mt-1 text-[10px] font-semibold px-2 py-1 rounded-md border ${style.badgeBgClass} truncate`}
                  >
                    {part.detail}
                  </div>
                </div>
              </a>
            );
          })}

          {/* 6th Slab: 9:16 Vertical Repair Reel Showcase */}
          {showVideoSlab && (
            <div className="rounded-2xl bg-slate-950/75 backdrop-blur-md border-2 border-cyan-400/75 hover:border-cyan-300 overflow-hidden flex flex-col shadow-lg">
              <div className="relative w-full bg-black flex items-center justify-center p-1.5 flex-1">
                {config.videoUrl ? (
                  <div
                    onClick={() => setVideoModalOpen(true)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setVideoModalOpen(true);
                      }
                    }}
                    aria-label="Watch 9:16 mobile repairing reel fullscreen"
                    className="relative aspect-[9/16] w-full max-w-[125px] rounded-xl overflow-hidden bg-slate-900 border border-white/20 cursor-pointer group"
                  >
                    <video
                      ref={inlineVideoRef}
                      src={config.videoUrl}
                      autoPlay
                      loop
                      muted={isMuted}
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-rose-600/90 text-white text-[9px] font-black tracking-wide">
                      9:16 REEL
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setVideoModalOpen(true);
                      }}
                      aria-label="Expand 9:16 video"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-black/65 hover:bg-black text-white flex items-center justify-center"
                    >
                      <Maximize2 className="w-3 h-3" />
                    </button>
                    <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={togglePlay}
                        aria-label={isPlaying ? 'Pause video' : 'Play video'}
                        className="w-6 h-6 rounded-md bg-black/70 hover:bg-black text-white flex items-center justify-center"
                      >
                        {isPlaying ? (
                          <Pause className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                        className="w-6 h-6 rounded-md bg-black/70 hover:bg-black text-white flex items-center justify-center"
                      >
                        {isMuted ? (
                          <VolumeX className="w-3 h-3" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <a
                    href={buildPartWhatsAppUrl('Live Repairing Video Demo')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative aspect-[9/16] w-full max-w-[125px] rounded-xl overflow-hidden bg-gradient-to-b from-[#4C0519] via-slate-900 to-cyan-950 border border-cyan-400/50 p-2 flex flex-col items-center justify-between text-center group"
                  >
                    <span className="px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 text-[9px] font-black tracking-wide">
                      9:16 REEL
                    </span>
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#FACC15] to-[#F97316] text-slate-950 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-extrabold text-cyan-200 leading-tight">
                        लाइव शॉप वीडियो
                      </div>
                      <div className="text-[9px] text-white/75 leading-tight">
                        Admin Panel se 9:16 upload karein
                      </div>
                    </div>
                  </a>
                )}
              </div>

              <div className="p-2.5 bg-white/5 border-t border-white/10">
                <div className="flex items-center gap-1 text-xs font-extrabold text-cyan-300 truncate">
                  <Film className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{config.videoTitle}</span>
                </div>
                <div className="text-[10px] text-white/80 mt-0.5 truncate">
                  {config.videoUrl ? 'Tap to Watch Full 9:16' : 'Vertical 9:16 Showcase'}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen 9:16 Reel Modal Player */}
      {videoModalOpen && config.videoUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Repairing 9:16 Video"
          onClick={() => setVideoModalOpen(false)}
        >
          <div
            className="relative w-full max-w-xs sm:max-w-sm rounded-3xl bg-slate-950 border border-white/20 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 flex items-center justify-between border-b border-white/10 bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-300 truncate">
                <Film className="w-4 h-4 shrink-0" />
                <span className="truncate">{config.videoTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setVideoModalOpen(false)}
                aria-label="Close video modal"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-[9/16] w-full bg-black">
              <video
                src={config.videoUrl}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
