interface CipherLogoProps {
  className?: string;
  showText?: boolean;
  textClassName?: string;
  badge?: string;
}

export function CipherLogo({
  className = 'w-8 h-8',
  showText = false,
  badge,
}: CipherLogoProps) {
  if (showText) {
    return (
      <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
        <img
          src="/assets/dealx-logo.png"
          alt="DealX — A Cipher Suite Solutions Product"
          width={589}
          height={161}
          className="h-9 sm:h-10 w-auto object-contain shrink-0 block"
        />
        {badge ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#EAF4FB] text-[#0B5CAB] border border-[#B3DBF5]">
            {badge}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center shrink-0 select-none">
      <img
        src="/assets/dealx-mark.png"
        alt="DealX"
        width={192}
        height={192}
        className={`${className} shrink-0 object-contain block`}
      />
    </div>
  );
}
