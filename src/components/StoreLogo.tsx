import React, { useEffect, useId, useState } from 'react';

interface StoreLogoProps {
  logoUrl?: string;
  sizeClass?: string;
}

export const DEFAULT_STORE_LOGO_URL = '/store-logo.jpg';

export const StoreLogo: React.FC<StoreLogoProps> = ({
  logoUrl,
  sizeClass = 'w-10 h-10',
}) => {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  const trimmedCustom = (logoUrl || '').trim();
  const effectiveSrc = trimmedCustom || DEFAULT_STORE_LOGO_URL;
  const isDefaultOfficialLogo = !trimmedCustom;

  useEffect(() => {
    setImgFailed(false);
  }, [effectiveSrc]);

  if (effectiveSrc && !imgFailed) {
    return (
      <div
        className={
          isDefaultOfficialLogo
            ? `${sizeClass} rounded-full shadow-sm shrink-0 overflow-hidden bg-white`
            : `${sizeClass} rounded-full p-[2.5px] bg-gradient-to-br from-[#F97316] via-[#DC2626] to-[#1E3A8A] shadow-sm shrink-0 overflow-hidden`
        }
      >
        <img
          src={effectiveSrc}
          alt="रवि मोबाइल एण्ड इलेक्ट्रॉनिक Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full rounded-full object-cover bg-white"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 shadow-sm overflow-hidden bg-white`}
      aria-label="रवि मोबाइल एण्ड इलेक्ट्रॉनिक — रवि गुप्ता 7999697974"
    >
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full block"
        role="img"
        aria-label="RM रवि मोबाइल एण्ड इलेक्ट्रॉनिक रवि गुप्ता 7999697974"
      >
        <defs>
          <linearGradient id={`ring-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F97316" />
            <stop offset="48%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
          <linearGradient id={`rm-3d-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="60%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
          <path id={`top-arch-${uid}`} d="M 16,60 A 44,44 0 1,1 104,60" />
        </defs>

        {/* Outer gradient ring: Orange (#F97316) -> Red (#DC2626) -> Royal Blue (#1E3A8A) */}
        <circle cx="60" cy="60" r="59" fill={`url(#ring-grad-${uid})`} />

        {/* Crisp white inner circle */}
        <circle cx="60" cy="60" r="52.5" fill="#FFFFFF" />
        <circle
          cx="60"
          cy="60"
          r="50"
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="0.6"
        />

        {/* Curved royal-blue Hindi text along the top arch */}
        <text
          fill="#1E3A8A"
          fontSize="7.5"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, Noto Sans Devanagari, sans-serif"
        >
          <textPath
            href={`#top-arch-${uid}`}
            startOffset="50%"
            textAnchor="middle"
          >
            रवि मोबाइल एण्ड इलेक्ट्रॉनिक
          </textPath>
        </text>

        {/* Red dynamic swoosh around center monogram */}
        <path
          d="M 27,63 C 23,44 39,30 62,31 C 79,32 91,42 93,57 C 87,43 74,36 58,36 C 39,36 28,48 31,64 Z"
          fill="#DC2626"
          opacity="0.92"
        />
        <path
          d="M 29,68 C 36,75 56,77 88,67 C 66,73 43,72 32,65 Z"
          fill="#F97316"
        />

        {/* 3D Red RM Monogram (shadow layer + main gradient layer) */}
        <text
          x="61.5"
          y="64.5"
          textAnchor="middle"
          fill="#7F1D1D"
          opacity="0.35"
          fontSize="30"
          fontWeight="900"
          letterSpacing="-1.5"
          fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
        >
          RM
        </text>
        <text
          x="60"
          y="63"
          textAnchor="middle"
          fill={`url(#rm-3d-${uid})`}
          stroke="#FFFFFF"
          strokeWidth="0.9"
          paintOrder="stroke"
          fontSize="30"
          fontWeight="900"
          letterSpacing="-1.5"
          fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
        >
          RM
        </text>

        {/* Bold Red owner name: रवि गुप्ता */}
        <text
          x="60"
          y="81"
          textAnchor="middle"
          fill="#DC2626"
          fontSize="9.8"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, Noto Sans Devanagari, sans-serif"
        >
          रवि गुप्ता
        </text>

        {/* Green WhatsApp icon + 7999697974 */}
        <g transform="translate(22, 87)">
          <circle cx="6.5" cy="6.5" r="6" fill="#16A34A" />
          <path
            d="M 4.5,4.1 C 4.2,4.1 4.0,4.5 4.0,5.0 C 4.0,6.8 5.8,8.7 7.6,8.7 C 8.1,8.7 8.5,8.5 8.5,8.2 L 8.5,7.3 C 8.5,7.1 8.3,7.0 8.1,7.0 L 7.2,6.8 C 7.0,6.8 6.9,6.9 6.8,7.0 L 6.4,7.4 C 5.8,7.1 5.4,6.7 5.1,6.1 L 5.5,5.7 C 5.6,5.6 5.7,5.5 5.7,5.3 L 5.5,4.4 C 5.5,4.2 5.4,4.1 5.2,4.1 Z"
            fill="#FFFFFF"
          />
          <text
            x="15"
            y="9.8"
            fill="#0F172A"
            fontSize="9.5"
            fontWeight="800"
            letterSpacing="0.4"
            fontFamily="JetBrains Mono, monospace"
          >
            7999697974
          </text>
        </g>
      </svg>
    </div>
  );
};
