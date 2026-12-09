import React from 'react';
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
  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} ${locked ? 'grayscale opacity-55' : ''}`}
      aria-label={fighter.name}
    >
      <defs>
        <linearGradient id={`bg-${fighter.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2640" />
          <stop offset="100%" stopColor="#0b101d" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill={`url(#bg-${fighter.id})`} />
      {/* Subtle radial spotlight */}
      <circle cx="60" cy="48" r="44" fill={fighter.chapanColor} opacity="0.24" />
      {/* Shoulders & Chapan */}
      <path
        d="M16 120 C18 88, 34 78, 60 78 C86 78, 102 88, 104 120 Z"
        fill={fighter.chapanColor}
      />
      {/* Open chest V-neck */}
      <path d="M46 78 L60 108 L74 78 Z" fill={fighter.skinTone} />
      {/* Gold embroidered lapel */}
      <path
        d="M44 79 L60 112 L76 79"
        fill="none"
        stroke={fighter.trimColor}
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      {/* Neck */}
      <rect x="51" y="62" width="18" height="20" rx="6" fill={fighter.skinTone} />
      {/* Jaw & Head */}
      <path
        d="M40 38 C40 24, 80 24, 80 38 L78 58 C76 68, 67 73, 60 73 C53 73, 44 68, 42 58 Z"
        fill={fighter.skinTone}
      />
      {/* Hair */}
      <path
        d="M38 40 C37 22, 52 17, 61 18 C72 18, 83 24, 82 40 C77 32, 68 30, 59 31 C49 32, 43 34, 38 40 Z"
        fill={fighter.hairColor}
      />
      {/* Brows & Eyes */}
      <path d="M45 43 L55 45" stroke={fighter.hairColor} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M75 43 L65 45" stroke={fighter.hairColor} strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="50" cy="49" r="2.2" fill="#111827" />
      <circle cx="70" cy="49" r="2.2" fill="#111827" />
      {/* Determined mouth */}
      <path d="M54 61 Q60 59 66 61" stroke="#7c4a35" strokeWidth="2.2" fill="none" strokeLinecap="round" />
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
