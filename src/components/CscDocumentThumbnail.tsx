import React from 'react';

export type CscDocId =
  | 'aadhaar'
  | 'pan'
  | 'sambal'
  | 'eshram'
  | 'ayushman'
  | 'certificates'
  | 'studio';

interface CscDocumentThumbnailProps {
  docId: CscDocId;
}

const MiniQrBlock: React.FC<{ color?: string }> = ({ color = '#0F172A' }) => (
  <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0" aria-hidden="true">
    <rect x="0" y="0" width="28" height="28" rx="2" fill="#FFFFFF" />
    <rect x="2" y="2" width="8" height="8" fill="none" stroke={color} strokeWidth="2" />
    <rect x="4.5" y="4.5" width="3" height="3" fill={color} />
    <rect x="18" y="2" width="8" height="8" fill="none" stroke={color} strokeWidth="2" />
    <rect x="20.5" y="4.5" width="3" height="3" fill={color} />
    <rect x="2" y="18" width="8" height="8" fill="none" stroke={color} strokeWidth="2" />
    <rect x="4.5" y="20.5" width="3" height="3" fill={color} />
    <path
      d="M12 3h4v3h-4zM12 9h2v4h-2zM16 12h4v2h-4zM12 16h5v3h-5zM20 16h5v4h-2v2h-3zM13 22h4v4h-4zM21 23h4v3h-4z"
      fill={color}
    />
  </svg>
);

const AshokaEmblemMini: React.FC<{ color?: string }> = ({ color = '#1E293B' }) => (
  <svg viewBox="0 0 20 24" className="w-3.5 h-4 shrink-0" aria-hidden="true">
    <circle cx="10" cy="6" r="3" fill={color} />
    <path d="M6 10h8l-1 6H7z" fill={color} />
    <rect x="5" y="17" width="10" height="2.5" rx="1" fill={color} />
    <circle cx="10" cy="18.25" r="0.9" fill="#FFFFFF" />
  </svg>
);

const PersonSilhouette: React.FC<{ bg?: string; shirt?: string }> = ({
  bg = '#E2E8F0',
  shirt = '#334155',
}) => (
  <div
    className="w-8 h-9 rounded-[4px] border border-slate-400/50 flex items-end justify-center overflow-hidden shrink-0"
    style={{ backgroundColor: bg }}
  >
    <svg viewBox="0 0 24 28" className="w-full h-full" aria-hidden="true">
      <circle cx="12" cy="10" r="4.5" fill="#78350F" />
      <path d="M4 28c0-5 3.5-8 8-8s8 3 8 8z" fill={shirt} />
    </svg>
  </div>
);

export const CscDocumentThumbnail: React.FC<CscDocumentThumbnailProps> = ({
  docId,
}) => {
  switch (docId) {
    case 'aadhaar':
      return (
        <div className="relative w-full aspect-[16/10] max-w-[210px] rounded-lg bg-white text-slate-900 border border-slate-300 shadow-sm overflow-hidden flex flex-col justify-between select-none">
          {/* Tricolor Header */}
          <div>
            <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-[#FF9933] to-orange-400" />
            <div className="px-2 py-1 bg-white border-b border-emerald-600/70 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1 min-w-0">
                <AshokaEmblemMini color="#1E293B" />
                <div className="leading-none">
                  <div className="text-[7px] font-black text-slate-800 tracking-tight">
                    भारत सरकार · GOVT. OF INDIA
                  </div>
                  <div className="text-[6.5px] font-bold text-[#DC2626]">
                    आधार · AADHAAR
                  </div>
                </div>
              </div>
              <span className="w-4 h-4 rounded-full bg-gradient-to-br from-orange-500 via-white to-emerald-600 border border-slate-300 shrink-0" />
            </div>
          </div>

          {/* Body */}
          <div className="px-2.5 py-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PersonSilhouette bg="#F1F5F9" shirt="#1D4ED8" />
              <div className="space-y-1 min-w-0">
                <div className="h-1.5 w-14 rounded bg-slate-800/80" />
                <div className="h-1 w-11 rounded bg-slate-400" />
                <div className="h-1 w-9 rounded bg-slate-400" />
              </div>
            </div>
            <MiniQrBlock color="#0F172A" />
          </div>

          {/* Masked UID + Red Bottom Bar */}
          <div className="border-t-2 border-[#DC2626] bg-slate-50 px-2 py-0.5 text-center">
            <div className="text-[9px] font-mono font-black tracking-widest text-slate-900 tabular-nums">
              XXXX XXXX 7974
            </div>
          </div>
        </div>
      );

    case 'pan':
      return (
        <div className="relative w-full aspect-[16/10] max-w-[210px] rounded-lg bg-gradient-to-br from-sky-200 via-blue-100 to-cyan-200 text-slate-900 border border-blue-400/70 shadow-sm overflow-hidden flex flex-col justify-between select-none">
          {/* Income Tax Header */}
          <div className="px-2 py-1 bg-gradient-to-r from-blue-900 to-sky-700 text-white flex items-center justify-between gap-1">
            <div className="leading-none">
              <div className="text-[6.5px] font-extrabold tracking-tight text-sky-100">
                आयकर विभाग · INCOME TAX DEPT.
              </div>
              <div className="text-[6px] font-bold text-amber-300">
                भारत सरकार · GOVT. OF INDIA
              </div>
            </div>
            <AshokaEmblemMini color="#FACC15" />
          </div>

          {/* Body */}
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PersonSilhouette bg="#DBEAFE" shirt="#1E3A8A" />
              <div className="space-y-1 min-w-0">
                <div className="text-[6px] font-bold text-blue-950 uppercase">
                  Permanent Account No.
                </div>
                <div className="text-[9px] font-mono font-black tracking-wider text-blue-950">
                  ABCDE1234F
                </div>
                <div className="h-1 w-14 rounded bg-blue-900/35" />
              </div>
            </div>

            {/* Holographic Strip + QR */}
            <div className="flex flex-col items-end gap-1">
              <MiniQrBlock color="#1E3A8A" />
              <div className="w-7 h-1.5 rounded-sm bg-gradient-to-r from-cyan-400 via-fuchsia-300 to-amber-300 opacity-90" />
            </div>
          </div>

          <div className="px-2 py-0.5 bg-blue-900/10 flex items-center justify-between text-[6px] font-semibold text-blue-950">
            <span>Signature</span>
            <span className="italic font-serif text-blue-900">Ravendra</span>
          </div>
        </div>
      );

    case 'sambal':
      return (
        <div className="relative w-full aspect-[16/10] max-w-[210px] rounded-lg bg-white text-slate-900 border border-emerald-500/70 shadow-sm overflow-hidden flex flex-col justify-between select-none">
          {/* Green & Yellow MP Sambal Header */}
          <div className="px-2 py-1 bg-gradient-to-r from-emerald-700 via-green-600 to-lime-600 text-white border-b-2 border-[#FACC15] flex items-center justify-between gap-1">
            <div className="leading-tight min-w-0">
              <div className="text-[7px] font-black text-[#FEF08A] truncate">
                मुख्यमंत्री जनकल्याण (संबल 2.0)
              </div>
              <div className="text-[6px] font-bold text-white/95">
                मध्यप्रदेश शासन · MP GOVT.
              </div>
            </div>
            <span className="w-4 h-4 rounded-full bg-[#FACC15] text-emerald-950 text-[6px] font-black flex items-center justify-center shrink-0">
              MP
            </span>
          </div>

          {/* Body */}
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 bg-gradient-to-b from-emerald-50/60 to-amber-50/40">
            <div className="flex items-center gap-2 min-w-0">
              <PersonSilhouette bg="#DCFCE7" shirt="#15803D" />
              <div className="space-y-1 min-w-0">
                <div className="text-[6.5px] font-extrabold text-emerald-900">
                  असंगठित श्रमिक कार्ड
                </div>
                <div className="h-1.5 w-14 rounded bg-emerald-800/70" />
                <div className="h-1 w-10 rounded bg-emerald-700/40" />
              </div>
            </div>
            <MiniQrBlock color="#14532D" />
          </div>

          <div className="px-2 py-0.5 bg-[#FACC15] text-emerald-950 flex items-center justify-between text-[7px] font-extrabold">
            <span>SAMBAL ID</span>
            <span className="font-mono">MP-2025-8841</span>
          </div>
        </div>
      );

    case 'eshram':
      return (
        <div className="relative w-full aspect-[16/10] max-w-[210px] rounded-lg bg-white text-slate-900 border border-orange-400/80 shadow-sm overflow-hidden flex flex-col justify-between select-none">
          {/* Orange & White Header */}
          <div className="px-2 py-1 bg-gradient-to-r from-[#EA580C] to-orange-500 text-white flex items-center justify-between gap-1">
            <div className="leading-tight min-w-0">
              <div className="text-[7.5px] font-black tracking-tight">
                ई-श्रम · e-SHRAM
              </div>
              <div className="text-[5.5px] font-semibold text-orange-100 truncate">
                Ministry of Labour &amp; Employment
              </div>
            </div>
            <AshokaEmblemMini color="#FFFFFF" />
          </div>

          {/* Body */}
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PersonSilhouette bg="#FFEDD5" shirt="#C2410C" />
              <div className="space-y-1 min-w-0">
                <div className="h-1.5 w-14 rounded bg-slate-800/80" />
                <div className="h-1 w-11 rounded bg-orange-600/50" />
                <div className="text-[6.5px] font-mono font-bold text-slate-800">
                  UAN: 1012 3456 7890
                </div>
              </div>
            </div>
            <MiniQrBlock color="#9A3412" />
          </div>

          <div className="h-1.5 w-full bg-gradient-to-r from-[#EA580C] via-amber-400 to-emerald-600" />
        </div>
      );

    case 'ayushman':
      return (
        <div className="relative w-full aspect-[16/10] max-w-[210px] rounded-lg bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-950 text-white border border-[#FACC15]/80 shadow-sm overflow-hidden flex flex-col justify-between select-none">
          {/* Blue & Gold PM-JAY Header */}
          <div className="px-2 py-1 bg-gradient-to-r from-[#FACC15] via-amber-300 to-yellow-400 text-slate-950 flex items-center justify-between gap-1">
            <div className="leading-none min-w-0">
              <div className="text-[7px] font-black truncate">
                आयुष्मान भारत · PM-JAY
              </div>
              <div className="text-[5.5px] font-bold text-blue-950">
                GOLDEN HEALTH CARD
              </div>
            </div>
            <span className="px-1 py-0.5 rounded bg-blue-950 text-[#FACC15] text-[6px] font-black shrink-0">
              ₹5L
            </span>
          </div>

          {/* Body */}
          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PersonSilhouette bg="#FEF08A" shirt="#1E40AF" />
              <div className="space-y-1 min-w-0">
                <div className="h-1.5 w-14 rounded bg-white/90" />
                <div className="h-1 w-11 rounded bg-[#FACC15]/80" />
                <div className="text-[6px] font-mono text-amber-200">
                  ABHA: 91-4420-81
                </div>
              </div>
            </div>
            <MiniQrBlock color="#1E3A8A" />
          </div>

          <div className="px-2 py-0.5 bg-white/10 text-[6px] font-bold text-[#FEF08A] flex items-center justify-between">
            <span>5 LAKH FREE COVER</span>
            <span>GOI</span>
          </div>
        </div>
      );

    case 'certificates':
      return (
        <div className="relative w-full aspect-[16/10] max-w-[210px] rounded-lg bg-amber-50/90 text-slate-900 border border-emerald-600/60 shadow-sm overflow-hidden p-1.5 flex items-center justify-center select-none">
          {/* Official MP e-District Certificate Sheet */}
          <div className="w-full h-full rounded border-2 border-double border-emerald-700 bg-white px-2.5 py-1.5 flex flex-col justify-between relative">
            <div className="flex items-center justify-between border-b border-emerald-200 pb-1">
              <AshokaEmblemMini color="#15803D" />
              <div className="text-center leading-none">
                <div className="text-[7px] font-black text-emerald-900">
                  म.प्र. लोक सेवा · e-District
                </div>
                <div className="text-[5.5px] font-bold text-slate-600">
                  आय / जाति / निवास प्रमाण पत्र
                </div>
              </div>
              <span className="text-[6px] font-mono font-bold text-emerald-800">
                MP
              </span>
            </div>

            <div className="space-y-1 my-auto py-1">
              <div className="h-1 w-full rounded bg-slate-300" />
              <div className="h-1 w-5/6 rounded bg-slate-300" />
              <div className="h-1 w-2/3 rounded bg-slate-200" />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[6px] font-mono text-slate-500">
                CERT #MP-3842
              </span>
              {/* Green Official Seal */}
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-600 text-emerald-800 text-[6px] font-black">
                ✓ VERIFIED
              </span>
            </div>
          </div>
        </div>
      );

    case 'studio':
      return (
        <div className="relative w-full aspect-[16/10] max-w-[210px] rounded-lg bg-gradient-to-br from-slate-900 via-slate-800 to-rose-950 text-white border border-rose-400/50 shadow-sm overflow-hidden p-2 flex items-center justify-between gap-2 select-none">
          {/* Sheet of 4 Urgent Passport Color Photos */}
          <div className="bg-white p-1 rounded shadow-md grid grid-cols-2 gap-1 shrink-0">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="w-6 h-7 rounded-[2px] bg-sky-100 border border-slate-300 flex items-end justify-center overflow-hidden"
              >
                <svg viewBox="0 0 24 28" className="w-full h-full" aria-hidden="true">
                  <circle cx="12" cy="10" r="4.5" fill="#78350F" />
                  <path d="M4 28c0-5 3.5-8 8-8s8 3 8 8z" fill="#DC2626" />
                </svg>
              </div>
            ))}
          </div>

          {/* Studio Camera Lens Graphic */}
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-1 min-w-0">
            <div className="w-11 h-11 rounded-full bg-slate-950 border-2 border-amber-400 flex items-center justify-center shadow-inner">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 via-cyan-400 to-rose-500 p-1 flex items-center justify-center">
                <div className="w-3 h-3 rounded-full bg-slate-950 ring-1 ring-white/60" />
              </div>
            </div>
            <div className="text-[7px] font-black tracking-wide text-amber-300 leading-none">
              COLOR STUDIO
            </div>
            <div className="text-[5.5px] font-semibold text-white/80 leading-none">
              Urgent Passport Print
            </div>
          </div>
        </div>
      );
  }
};
