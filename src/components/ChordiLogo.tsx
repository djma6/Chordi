import React from 'react';

interface ChordiLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom luxury Blue-to-Pink harmonic bar monogram icon for Chordi / کوردی.
 */
export const ChordiLogo: React.FC<ChordiLogoProps> = ({ size = 32, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 drop-shadow-[0_4px_14px_rgba(56,189,248,0.32)] ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="chordi-squircle-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0D162C" />
        <stop offset="55%" stopColor="#141835" />
        <stop offset="100%" stopColor="#26102F" />
      </linearGradient>
      <linearGradient id="chordi-ring" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.85" />
        <stop offset="50%" stopColor="#818CF8" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#EC4899" stopOpacity="0.85" />
      </linearGradient>
      <linearGradient id="chordi-bar-1" x1="17" y1="26" x2="17" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7DD3FC" />
        <stop offset="100%" stopColor="#0EA5E9" />
      </linearGradient>
      <linearGradient id="chordi-bar-2" x1="29" y1="15" x2="29" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="55%" stopColor="#818CF8" />
        <stop offset="100%" stopColor="#EC4899" />
      </linearGradient>
      <linearGradient id="chordi-bar-3" x1="41" y1="22" x2="41" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#C084FC" />
        <stop offset="100%" stopColor="#EC4899" />
      </linearGradient>
      <linearGradient id="chordi-bar-4" x1="51" y1="13" x2="51" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F9A8D4" />
        <stop offset="100%" stopColor="#DB2777" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="17" fill="url(#chordi-squircle-bg)" />
    <rect x="2" y="2" width="60" height="60" rx="17" stroke="url(#chordi-ring)" strokeWidth="2.2" />
    <rect x="13" y="27" width="8" height="22" rx="4" fill="url(#chordi-bar-1)" />
    <rect x="25" y="16" width="8" height="33" rx="4" fill="url(#chordi-bar-2)" />
    <rect x="37" y="22" width="8" height="27" rx="4" fill="url(#chordi-bar-3)" />
    <rect x="49" y="13" width="4.5" height="36" rx="2.25" fill="url(#chordi-bar-4)" />
    <path d="M12 10.5C22 6 42 6 52 10.5" stroke="white" strokeOpacity="0.24" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
