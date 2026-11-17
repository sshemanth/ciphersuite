interface CipherLogoProps {
  className?: string;
  showText?: boolean;
  textClassName?: string;
  badge?: string;
}

export function CipherLogo({
  className = 'w-8 h-8',
  showText = false,
  textClassName = 'text-base font-extrabold tracking-tight text-slate-900',
  badge,
}: CipherLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${className} shrink-0 drop-shadow-md`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cipher-gradient" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EC4899" />
            <stop offset="50%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
          <linearGradient id="cipher-surface" x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#F8FAFC" />
          </linearGradient>
          <linearGradient id="cipher-facet" x1="6" y1="14" x2="42" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
        </defs>

        {/* Outer Hexagonal Shield Frame with Radiant Gradient Stroke */}
        <path
          d="M24 4L42 14V34L24 44L6 34V14L24 4Z"
          fill="url(#cipher-surface)"
          stroke="url(#cipher-gradient)"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Left Isometric Facet */}
        <path d="M24 24L6 14V34L24 44V24Z" fill="url(#cipher-facet)" fillOpacity="0.85" />

        {/* Right Isometric Facet */}
        <path d="M24 24L42 14V34L24 44V24Z" fill="url(#cipher-facet)" fillOpacity="0.95" />

        {/* Top Geometric Facet with Radiant Gradient */}
        <path d="M24 4L42 14L24 24L6 14L24 4Z" fill="url(#cipher-gradient)" fillOpacity="0.9" />

        {/* Inner Cipher Hexagon */}
        <path
          d="M24 16L32 21V29L24 34L16 29V21L24 16Z"
          fill="#FFFFFF"
          stroke="url(#cipher-gradient)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Central Quantum Core */}
        <circle cx="24" cy="25" r="3.5" fill="#8B5CF6" />
        <circle cx="24" cy="25" r="1.5" fill="#FFFFFF" />
      </svg>

      {showText && (
        <div className="flex items-center gap-2">
          <span className={`font-display ${textClassName}`}>
            Cipher<span className="rainbow-text">Suite</span>
          </span>
          {badge ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-gradient-to-r from-pink-100 via-purple-100 to-sky-100 text-purple-700 border border-purple-200/50 shadow-2xs">
              {badge}
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-gradient-to-r from-pink-100 via-purple-100 to-sky-100 text-purple-700 border border-purple-200/50 shadow-2xs">
              4.0 AURA
            </span>
          )}
        </div>
      )}
    </div>
  );
}
