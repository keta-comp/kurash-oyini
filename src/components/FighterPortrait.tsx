import React, { useEffect, useState } from 'react';
import { FighterConfig } from '../types/game';

interface FighterPortraitProps {
  fighter: FighterConfig;
  locked?: boolean;
  className?: string;
}

export const FighterPortrait: React.FC<FighterPortraitProps> = ({
  fighter,
  locked = false,
  className = 'w-full h-full',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [fighter.id, fighter.portraitUrl]);

  if (fighter.portraitUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-950 ${className}`}>
        <img
          src={fighter.portraitUrl}
          alt={fighter.name}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover object-top transition-transform duration-200 ${
            locked ? 'grayscale brightness-75 contrast-95' : ''
          }`}
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/5"
          aria-hidden="true"
        />
      </div>
    );
  }

  // Detailed studio-shaded vector portrait for unlockable champions & fallback safety
  const hasBeard = fighter.id === 'timur' || fighter.id === 'erbol';
  const hasMustache = fighter.id === 'sultan' || hasBeard;
  const uid = `fp-${fighter.id}`;

  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} ${locked ? 'grayscale brightness-75' : ''}`}
      aria-label={fighter.name}
    >
      <defs>
        <radialGradient id={`${uid}-bg`} cx="50%" cy="34%" r="72%">
          <stop offset="0%" stopColor={fighter.chapanColor} stopOpacity="0.45" />
          <stop offset="52%" stopColor="#131c31" />
          <stop offset="100%" stopColor="#070b14" />
        </radialGradient>
        <linearGradient id={`${uid}-skin`} x1="0.2" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor={fighter.skinTone} />
          <stop offset="68%" stopColor={fighter.skinTone} />
          <stop offset="100%" stopColor="#6f4328" />
        </linearGradient>
        <linearGradient id={`${uid}-chapan`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={fighter.chapanColor} />
          <stop offset="100%" stopColor="#090e1a" />
        </linearGradient>
        <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff3bf" />
          <stop offset="55%" stopColor={fighter.trimColor} />
          <stop offset="100%" stopColor="#925b0b" />
        </linearGradient>
      </defs>

      <rect width="120" height="120" fill={`url(#${uid}-bg)`} />

      {/* Arena Rim Halo */}
      <circle cx="60" cy="44" r="38" fill="none" stroke={fighter.trimColor} strokeOpacity="0.16" strokeWidth="1.2" />

      {/* Broad Chapan Shoulders */}
      <path
        d="M8 122 C11 86, 30 74, 60 74 C90 74, 109 86, 112 122 Z"
        fill={`url(#${uid}-chapan)`}
      />
      {/* Quilted diamond stitch texture lines */}
      <g stroke="#ffffff" strokeOpacity="0.09" strokeWidth="1">
        <path d="M18 118 L44 82 M28 122 L52 90 M76 82 L102 118 M68 90 L92 122" />
        <path d="M14 96 L38 122 M82 122 L106 96" />
      </g>

      {/* Chest V-neck skin & neck */}
      <path d="M46 75 L60 112 L74 75 Z" fill={`url(#${uid}-skin)`} />
      <path d="M46 75 L60 112 L60 75 Z" fill="#000000" fillOpacity="0.14" />
      <rect x="49" y="59" width="22" height="22" rx="8" fill={`url(#${uid}-skin)`} />
      <path d="M49 66 Q60 73 71 66 L71 76 Q60 80 49 76 Z" fill="#2d170b" fillOpacity="0.22" />

      {/* Embroidered Chapan Collar Lapels */}
      <path
        d="M39 76 L60 116 L81 76"
        fill="none"
        stroke={`url(#${uid}-gold)`}
        strokeWidth="6.5"
        strokeLinejoin="round"
      />
      <path
        d="M42 76 L60 110 L78 76"
        fill="none"
        stroke="#1b1410"
        strokeOpacity="0.45"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Belt hint at bottom */}
      <rect x="26" y="114" width="68" height="7" rx="2" fill={fighter.beltColor} />

      {/* Ears */}
      <ellipse cx="38.5" cy="48" rx="3.4" ry="6.2" fill={fighter.skinTone} />
      <ellipse cx="81.5" cy="48" rx="3.4" ry="6.2" fill={fighter.skinTone} />

      {/* Sculpted Face & Jaw */}
      <path
        d="M39 36 C39 19, 81 19, 81 36 L79 56 C77 67, 68 72.5, 60 72.5 C52 72.5, 43 67, 41 56 Z"
        fill={`url(#${uid}-skin)`}
      />
      {/* Cheekbone & jawline shadows */}
      <path
        d="M41 50 Q44 65 60 71 Q48 67 43 56 Z"
        fill="#3e1e0d"
        fillOpacity="0.2"
      />
      <path
        d="M79 50 Q76 65 60 71 Q72 67 77 56 Z"
        fill="#3e1e0d"
        fillOpacity="0.28"
      />

      {/* Hair */}
      <path
        d="M37 40 C36 18, 52 13, 61 14 C73 14, 84 21, 83 40 C79 31, 70 28, 60 28.5 C49 29, 42 32, 37 40 Z"
        fill={fighter.hairColor}
      />
      <path
        d="M45 22 Q60 18 74 23"
        stroke="#ffffff"
        strokeOpacity="0.16"
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
      />

      {/* Strong Eyebrows & Detailed Eyes */}
      <path d="M44 41.5 Q50 39.5 56 42.5" stroke={fighter.hairColor} strokeWidth="2.8" fill="none" strokeLinecap="round" />
      <path d="M76 41.5 Q70 39.5 64 42.5" stroke={fighter.hairColor} strokeWidth="2.8" fill="none" strokeLinecap="round" />

      <ellipse cx="50" cy="46.5" rx="4.2" ry="2.2" fill="#f8fafc" />
      <ellipse cx="70" cy="46.5" rx="4.2" ry="2.2" fill="#f8fafc" />
      <circle cx="50.3" cy="46.5" r="1.9" fill="#1e1510" />
      <circle cx="70.3" cy="46.5" r="1.9" fill="#1e1510" />
      <circle cx="51" cy="45.8" r="0.65" fill="#ffffff" />
      <circle cx="71" cy="45.8" r="0.65" fill="#ffffff" />

      {/* Nose bridge & tip */}
      <path d="M60 44 L59 54.5 L62 55.5" stroke="#5b341e" strokeOpacity="0.45" strokeWidth="1.6" fill="none" strokeLinecap="round" />

      {/* Optional Beard & Mustache */}
      {hasBeard && (
        <path
          d="M41 53 C42 66, 51 73, 60 73 C69 73, 78 66, 79 53 C76 59, 69 63, 60 63 C51 63, 44 59, 41 53 Z"
          fill={fighter.hairColor}
          fillOpacity="0.88"
        />
      )}
      {hasMustache && (
        <path
          d="M52 59.5 Q60 56 68 59.5 Q64 61 60 60 Q56 61 52 59.5 Z"
          fill={fighter.hairColor}
        />
      )}

      {/* Firm Mouth */}
      <path d="M54.5 61.8 Q60 60.5 65.5 61.8" stroke="#6f3626" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
};

export const KuresCrestSvg: React.FC<{ className?: string }> = ({ className = 'w-20 h-12' }) => (
  <svg viewBox="0 0 160 86" className={className} aria-hidden="true">
    {/* Stylized twin wrestlers grappling crest */}
    <path
      d="M28 74 L46 42 L66 44 L76 64 M46 42 L38 22 M66 44 L84 36"
      stroke="#f3c458"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
    <circle cx="48" cy="18" r="8" fill="#f3c458" />
    <path
      d="M132 74 L114 42 L94 44 L84 64 M114 42 L122 22 M94 44 L76 36"
      stroke="#eab349"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
    <circle cx="112" cy="18" r="8" fill="#eab349" />
    {/* Bottom ornament line */}
    <path d="M18 78 Q80 68 142 78" stroke="#eab349" strokeWidth="3" fill="none" strokeLinecap="round" />
  </svg>
);
