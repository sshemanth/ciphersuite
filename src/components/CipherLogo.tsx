interface CipherLogoProps {
  className?: string;
  showText?: boolean;
  textClassName?: string;
  badge?: string;
}

export function CipherLogo({
  className = 'w-8 h-8',
  showText = false,
  textClassName = 'text-xl font-bold tracking-tight text-[#0F2A4A]',
  badge,
}: CipherLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${className} shrink-0 drop-shadow-xs`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="logo-accent" x1="16" y1="12" x2="32" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <linearGradient id="logo-surface" x1="24" y1="4" x2="24" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#F1F5F9" />
          </linearGradient>
        </defs>

        {/* Outer Hexagonal Shield Frame */}
        <path
          d="M24 4L42 14V34L24 44L6 34V14L24 4Z"
          fill="url(#logo-surface)"
          stroke="#38BDF8"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Left Isometric Facet */}
        <path d="M24 24L6 14V34L24 44V24Z" fill="#E2E8F0" fillOpacity="0.9" />

        {/* Right Isometric Facet */}
        <path d="M24 24L42 14V34L24 44V24Z" fill="#E2E8F0" fillOpacity="0.95" />

        {/* Top Geometric Facet */}
        <path d="M24 4L42 14L24 24L6 14L24 4Z" fill="url(#logo-accent)" fillOpacity="0.85" />

        {/* Inner Cipher Core */}
        <path
          d="M24 16L32 21V29L24 34L16 29V21L24 16Z"
          fill="#E2E8F0"
          stroke="#38BDF8"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Central Quantum Core */}
        <circle cx="24" cy="25" r="3.5" fill="#38BDF8" />
        <circle cx="24" cy="25" r="1.5" fill="#FFFFFF" />
      </svg>

      {showText && (
        <div className="flex items-center gap-2">
          <span className={`font-display ${textClassName}`}>
            Cipher<span className="text-[#0284C7]">Suite</span>
          </span>
          {badge && (
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold tracking-wider bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]">
              {badge}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
