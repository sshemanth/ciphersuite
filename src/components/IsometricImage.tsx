import { Layers } from 'lucide-react';
import { useState } from 'react';

interface IsometricImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackLabel?: string;
}

export function IsometricImage({
  src,
  alt,
  className = '',
  imgClassName = 'w-full h-full object-contain',
  fallbackLabel = 'CipherSuite floor',
}: IsometricImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EDF2F7] to-[#E2E8F0] text-[#0F2A4A] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Layers className="w-8 h-8 text-[#186777] mb-2" aria-hidden="true" />
        <span className="font-display text-xs font-semibold">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    </div>
  );
}
